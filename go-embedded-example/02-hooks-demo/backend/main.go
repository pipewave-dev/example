package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	pipewave "github.com/pipewave-dev/go-pkg"
	pwPubsub "github.com/pipewave-dev/go-pkg/export/adapters/pubsub/valkey"
	pwQueue "github.com/pipewave-dev/go-pkg/export/adapters/queue/valkey"
	pwRepo "github.com/pipewave-dev/go-pkg/export/adapters/repo/postgresql"
	pwTypes "github.com/pipewave-dev/go-pkg/export/types"

	handlemsg "hooksdemo/handle-msg"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pw := pipewave.New(pipewave.PipewaveConfig{
		ConfigStore:       getConfig(),
		RepositoryFactory: pwRepo.PostgresRepo,
		QueueFactory:      pwQueue.QueueValkey,
		PubsubFactory:     pwPubsub.PubsubValkey,
	})

	handler := handlemsg.New(pw)

	pw.SetFns(&pwTypes.Fns{
		InspectToken:      inspectToken,
		HandleMessage:     handler,
		OnNewConnection:   nil,
		OnCloseConnection: nil,
	})

	if envBoolOr("IS_ACTOR", false) {
		fmt.Println("IS_ACTOR=true: starting broadcasters")
		handler.StartBroadcasters(ctx)
	} else {
		fmt.Println("IS_ACTOR=false: broadcaster disabled on this instance")
		server := &http.Server{
			Addr:    ":8080",
			Handler: http.StripPrefix("/pipewave", pw.Mux()),
		}

		go func() {
			fmt.Println("Starting server on :8080")
			if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
				fmt.Fprintln(os.Stderr, err.Error())
			}
		}()

		go func() {
			<-ctx.Done()
			shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if err := server.Shutdown(shutdownCtx); err != nil {
				fmt.Fprintln(os.Stderr, err.Error())
			}
		}()
	}

	<-ctx.Done()
	fmt.Println("Shutting down...")
	pw.Shutdown()
}

func getConfig() pipewave.ConfigStore {
	podName := envOr("POD_NAME", "pod-unknown")

	valkeyAddr := envOr("VALKEY_ADDR", "localhost:6379")
	valkeyPassword := envOr("VALKEY_PASSWORD", "veryStrongP@ssw0rd")

	postgresHost := envOr("POSTGRES_HOST", "localhost")
	postgresPort := envIntOr("POSTGRES_PORT", 29102)
	postgresUser := envOr("POSTGRES_USER", "postgres")
	postgresPassword := envOr("POSTGRES_PASSWORD", "postgres")
	postgresDB := envOr("POSTGRES_DB", "postgres")

	return pipewave.ConfigFromStruct(
		pwTypes.EnvType{
			Info: &pwTypes.InfoT{
				Env:         "echo-demo",
				PodName:     podName,
				ContainerID: podName, // For demonstration purposes, we use the pod name as the container ID. In a production environment, you may prefer to use the actual container ID or generate a UUID for each instance by leaving this field empty.
			},
			AutoMigration: envBoolOr("AUTO_MIGRATION", false),
			AnonymousInstance: &pwTypes.AnonymousInstanceT{
				Secret: "test-secret",
			},
			PingChecker: &pwTypes.PingCheckerT{
				PingIdleAfter: 15 * time.Second,
				PongTimeout:   3 * time.Second,
			},
			ActiveConnection: &pwTypes.ActiveConnectionT{
				HeartbeatCutoff: time.Minute * 2,
				PendingMsgTTL:   time.Minute * 2,
			},
			WorkerPool: &pwTypes.WorkerPoolT{
				Buffer:         100,
				UpperThreshold: 80,
				LowerThreshold: 20,
			},
			RateLimiter: &pwTypes.RateLimiterT{
				UserRate:       100,
				UserBurst:      200,
				AnonymousRate:  10,
				AnonymousBurst: 20,
			},
			ExtractHeader: &pwTypes.ExtractHeaderT{
				TraceIDHeader: "X-Trace-ID",
				IpHeader:      "X-Real-IP",
			},
			Cors: &pwTypes.CorsT{
				Enabled:        true,
				ExactlyOrigins: []string{},
				RegexOrigins:   []string{`^(https?://)?localhost(:\d+)?/?$`},
			},
			Otel: &pwTypes.OtelT{
				Enabled:  false,
				LogLevel: -4, // Debug level
			},
			Valkey: &pwTypes.ValkeyT{
				PrimaryAddress: valkeyAddr,
				ReplicaAddress: valkeyAddr,
				Password:       valkeyPassword,
				DatabaseIdx:    0,
			},
			Postgres: &pwTypes.PostgresT{
				CreateTables: true,
				Host:         postgresHost,
				Port:         postgresPort,
				DBName:       postgresDB,
				User:         postgresUser,
				Password:     postgresPassword,
				SSLMode:      "disable",
				MaxConns:     15,
				MinConns:     1,
			},
		},
	)
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func envIntOr(key string, fallback int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return fallback
}

func envBoolOr(key string, fallback bool) bool {
	if v := os.Getenv(key); v != "" {
		if b, err := strconv.ParseBool(v); err == nil {
			return b
		}
	}
	return fallback
}

func inspectToken(ctx context.Context, token string, headers http.Header) (username string, IsAnonymous bool, metadata map[string]string, err error) {
	// For demo purpose: token is username
	return trimToken(token), false, nil, nil
}

func trimToken(token string) string {
	token = strings.TrimSpace(token)
	token = strings.TrimPrefix(token, "Bearer ")
	return strings.TrimSpace(token)
}
