package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	pw "github.com/pipewave-dev/go-pkg"
	pwPubsub "github.com/pipewave-dev/go-pkg/export/adapters/pubsub/valkey"
	pwQueue "github.com/pipewave-dev/go-pkg/export/adapters/queue/valkey"
	pwRepo "github.com/pipewave-dev/go-pkg/export/adapters/repo/postgresql"
	pwTypes "github.com/pipewave-dev/go-pkg/export/types"
)

func main() {
	fmt.Println("pwecho started")

	pw := pw.New(pw.PipewaveConfig{
		ConfigStore:       getConfig(),
		RepositoryFactory: pwRepo.PostgresRepo,
		QueueFactory:      pwQueue.QueueValkey,
		PubsubFactory:     pwPubsub.PubsubValkey,
		// SlogIns           -> Give your slog instance (default is slog.Default())
	})
	pw.SetFns(&pwTypes.Fns{
		InspectToken:      inspectToken,
		HandleMessage:     &handleMsg{i: pw},
		OnNewConnection:   nil,
		OnCloseConnection: nil,
	})

	// inject metrics handler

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

func getConfig() pw.ConfigStore {
	return pw.ConfigFromStruct(
		pwTypes.EnvType{
			Info: &pwTypes.InfoT{
				Env:     "pwecho",
				PodName: "pod-local",
			},
			AutoMigration: true,
			AnonymousInstance: &pwTypes.AnonymousInstanceT{
				Secret: "test-secret",
			},
			PingChecker: &pwTypes.PingCheckerT{
				PingIdleAfter: 15 * time.Second,
				PongTimeout:   3 * time.Second, // 30 seconds
			},
			ActiveConnection: &pwTypes.ActiveConnectionT{
				HeartbeatCutoff: 3 * time.Minute, // 3 minutes
				PendingMsgTTL:   3 * time.Minute, // 3 minutes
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
				RegexOrigins:   []string{`^(https?://)?localhost:(\d+)/?$`},
			},
			Otel: &pwTypes.OtelT{
				Enabled:  false,
				LogLevel: -4, // -4: Debug
			},
			Valkey: &pwTypes.ValkeyT{
				PrimaryAddress: "localhost:29103",
				ReplicaAddress: "localhost:29103",
				Password:       "veryStrongP@ssw0rd",
				DatabaseIdx:    0,
			},
			Postgres: &pwTypes.PostgresT{
				CreateTables: true,
				Host:         "localhost",
				Port:         29104,
				DBName:       "postgres",
				User:         "postgres",
				Password:     "postgres",
				SSLMode:      "disable",
				MaxConns:     15,
				MinConns:     1,
			},
		},
	)
}

func inspectToken(ctx context.Context, token string, headers http.Header) (username string, isAnonymous bool, metadata map[string]string, err error) {
	// For demo purpose: token is username, but in real app, you should inspect token to get real userID
	return trimToken(token), false, nil, nil
}

func trimToken(token string) string {
	token = strings.TrimSpace(token)
	token = strings.TrimPrefix(token, "Bearer ")
	return strings.TrimSpace(token)
}
