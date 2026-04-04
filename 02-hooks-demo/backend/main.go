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
	ddbRepo "github.com/pipewave-dev/go-pkg/core/repository/impl-postgres"
	configprovider "github.com/pipewave-dev/go-pkg/provider/config-provider"
	pubsubprovider "github.com/pipewave-dev/go-pkg/provider/pubsub"
	queueprovider "github.com/pipewave-dev/go-pkg/provider/queue"

	handlemsg "hooksdemo/handle-msg"
)

func main() {
	pw := pipewave.NewPipewave(pipewave.PipewaveConfig{
		ConfigStore:       getConfig(),
		RepositoryFactory: ddbRepo.NewPostgresRepo,
		QueueFactory:      queueprovider.QueueValkey,
		PubsubFactory:     pubsubprovider.PubsubValkey,
	})

	handler := handlemsg.New(pw)

	pw.SetFns(&pipewave.FunctionStore{
		InspectToken:      inspectToken,
		HandleMessage:     handler,
		OnNewConnection:   nil,
		OnCloseConnection: nil,
	})

	if os.Getenv("IS_ACTOR") == "true" {
		fmt.Println("IS_ACTOR=true: starting broadcasters")
		handler.StartBroadcasters()
	} else {
		fmt.Println("IS_ACTOR=false: broadcaster disabled on this instance")
	}

	server := &http.Server{
		Addr:    ":8080",
		Handler: http.StripPrefix("/pipewave", pw.Mux()),
	}

	go func() {
		fmt.Println("Starting server on :8080")
		if err := server.ListenAndServe(); err != nil {
			fmt.Fprintln(os.Stderr, err.Error())
		}
	}()

	signalChan := make(chan os.Signal, 1)
	signal.Notify(signalChan, os.Interrupt, syscall.SIGTERM)
	<-signalChan
	fmt.Println("Shutting down server...")
	pw.Shutdown()
}

func getConfig() configprovider.ConfigStore {
	podName := envOr("POD_NAME", "pod-1")

	valkeyAddr := envOr("VALKEY_ADDR", "localhost:6379")
	valkeyPassword := envOr("VALKEY_PASSWORD", "veryStrongP@ssw0rd")

	postgresHost := envOr("POSTGRES_HOST", "localhost")
	postgresPort := envIntOr("POSTGRES_PORT", 29102)
	postgresUser := envOr("POSTGRES_USER", "postgres")
	postgresPassword := envOr("POSTGRES_PASSWORD", "postgres")
	postgresDB := envOr("POSTGRES_DB", "postgres")

	return configprovider.FromGoStruct(
		pipewave.ConfigEnv{
			Env:     "echo-demo",
			PodName: podName,
			PingChecker: configprovider.PingCheckerT{
				PingIdleAfter: 15 * time.Second,
				PongTimeout:   3 * time.Second,
			},
			ActiveConnection: configprovider.ActiveConnectionT{
				HeartbeatCutoff: time.Minute * 2,
				PendingMsgTTL:   time.Minute * 2,
			},
			WorkerPool: configprovider.WorkerPoolT{
				Buffer:         100,
				UpperThreshold: 80,
				LowerThreshold: 20,
			},
			RateLimiter: configprovider.RateLimiterT{
				UserRate:       100,
				UserBurst:      200,
				AnonymousRate:  10,
				AnonymousBurst: 20,
			},
			TraceIDHeader: "X-Trace-ID",
			IpHeader:      "X-Real-IP",
			Cors: configprovider.CorsConfig{
				Enabled:        true,
				ExactlyOrigins: []string{},
				RegexOrigins:   []string{`^(https?://)?localhost(:\d+)?/?$`},
			},
			Otel: configprovider.OtelT{
				Enabled: false,
			},
			Valkey: configprovider.ValkeyT{
				PrimaryAddress: valkeyAddr,
				ReplicaAddress: valkeyAddr,
				Password:       valkeyPassword,
				DatabaseIdx:    0,
			},
			Postgres: configprovider.PostgresT{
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

func inspectToken(ctx context.Context, token string, headers http.Header) (username string, IsAnonymous bool, metadata map[string]string, err error) {
	// For demo purpose: token is username
	return trimToken(token), false, nil, nil
}

func trimToken(token string) string {
	token = strings.TrimSpace(token)
	token = strings.TrimPrefix(token, "Bearer ")
	return strings.TrimSpace(token)
}
