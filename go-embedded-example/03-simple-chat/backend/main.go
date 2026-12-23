package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os/signal"
	"strings"
	"syscall"
	"time"

	pipewave "github.com/pipewave-dev/go-pkg"
	pwPubsub "github.com/pipewave-dev/go-pkg/export/adapters/pubsub/valkey"
	pwQueue "github.com/pipewave-dev/go-pkg/export/adapters/queue/valkey"
	pwRepo "github.com/pipewave-dev/go-pkg/export/adapters/repo/postgresql"
	pwTypes "github.com/pipewave-dev/go-pkg/export/types"
)

func main() {
	// 1. Create the module. New connects to Postgres and Valkey and panics if it cannot.
	pw := pipewave.New(pipewave.PipewaveConfig{
		ConfigStore:       pipewave.ConfigFromStruct(config()),
		RepositoryFactory: pwRepo.PostgresRepo,
		QueueFactory:      pwQueue.QueueValkey,
		PubsubFactory:     pwPubsub.PubsubValkey,
	})

	// 2. Tell Pipewave who is connecting and what to do with their messages.
	pw.SetFns(&pwTypes.Fns{
		InspectToken:  inspectToken,
		HandleMessage: &chatHandler{pw: pw},
	})

	// 3. Mount it in your own HTTP server, here under /pipewave.
	server := &http.Server{
		Addr:    ":8080",
		Handler: http.StripPrefix("/pipewave", pw.Mux()),
	}
	// New returns shortly before the module accepts connections. Wait for it, so that
	// no client connects too early.
	for !pw.IsHealthy() {
		time.Sleep(50 * time.Millisecond)
	}
	go func() {
		log.Println("listening on http://localhost:8080/pipewave")
		if err := server.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()

	// 4. On Ctrl+C, stop accepting requests first, then close the sessions.
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	<-ctx.Done()
	log.Println("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = server.Shutdown(shutdownCtx)
	pw.Shutdown()
}

// Only settings without a usable default are listed. The passwords match docker-compose.yml.
func config() pwTypes.EnvType {
	return pwTypes.EnvType{
		Info:          &pwTypes.InfoT{Env: "development"},
		AutoMigration: true, // create the tables on first start
		AnonymousInstance: &pwTypes.AnonymousInstanceT{
			Secret: "dev-only-secret", // same value on every replica
		},
		Cors: &pwTypes.CorsT{
			Enabled:      true,
			RegexOrigins: []string{`http://localhost:\d+`}, // the Vite dev server
		},
		Valkey: &pwTypes.ValkeyT{
			PrimaryAddress: "localhost:29105",
			ReplicaAddress: "localhost:29105",
			Password:       "veryStrongP@ssw0rd",
		},
		Postgres: &pwTypes.PostgresT{
			Host:     "localhost",
			Port:     29106,
			DBName:   "postgres",
			User:     "postgres",
			Password: "postgres",
			SSLMode:  "disable",
		},
	}
}

// inspectToken decides who is connecting. THIS IS NOT AUTHENTICATION: the token is
// the user name, so anyone can be anyone. A real application verifies a session or
// a signed token here and returns an error when it is invalid.
func inspectToken(ctx context.Context, token string, headers http.Header) (userID string, isAnonymous bool, metadata map[string]string, err error) {
	// token is the raw Authorization header, "Bearer " included.
	userID = strings.TrimSpace(strings.TrimPrefix(token, "Bearer "))
	if userID == "" {
		return "", false, nil, errors.New("missing token")
	}
	return userID, false, nil, nil
}
