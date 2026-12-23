package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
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
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	pw := pipewave.New(pipewave.PipewaveConfig{
		ConfigStore:       pipewave.ConfigFromStruct(config()),
		RepositoryFactory: pwRepo.PostgresRepo,
		QueueFactory:      pwQueue.QueueValkey,
		PubsubFactory:     pwPubsub.PubsubValkey,
	})

	h := &handler{pw: pw}
	pw.SetFns(&pwTypes.Fns{
		InspectToken:    inspectToken,
		HandleMessage:   h,
		OnNewConnection: h,
	})
	// Fns.OnCloseConnection covers WebSocket sessions only. OnCloseRegister also
	// covers long polling.
	pw.Services().OnCloseRegister().RegisterAll(h.sessionsChanged)

	// Only one instance runs the clock, otherwise every tick is sent several times.
	if os.Getenv("IS_ACTOR") == "true" {
		log.Println("this instance runs the clock")
		go h.runClock(ctx)
	}

	// New returns shortly before the module accepts connections. Wait for it, so that
	// no client connects too early.
	for !pw.IsHealthy() {
		time.Sleep(50 * time.Millisecond)
	}

	mux := http.NewServeMux()
	mux.Handle("/pipewave/", http.StripPrefix("/pipewave", pw.Mux()))
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		if !pw.IsHealthy() {
			w.WriteHeader(http.StatusServiceUnavailable)
		}
	})

	server := &http.Server{Addr: ":8080", Handler: mux}
	go func() {
		log.Println("listening on :8080")
		if err := server.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()

	<-ctx.Done()
	log.Println("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = server.Shutdown(shutdownCtx)
	pw.Shutdown()
}

// The addresses and passwords match docker-compose.yml, which also starts this program.
func config() pwTypes.EnvType {
	return pwTypes.EnvType{
		Info: &pwTypes.InfoT{
			Env:         "development",
			ContainerID: os.Getenv("POD_NAME"), // must be unique; random when empty
		},
		// Only one instance creates the tables; the others start after it.
		AutoMigration: os.Getenv("AUTO_MIGRATION") == "true",
		AnonymousInstance: &pwTypes.AnonymousInstanceT{
			Secret: "dev-only-secret", // same value on every instance
		},
		ActiveConnection: &pwTypes.ActiveConnectionT{
			// How long messages are kept for a session that lost its connection,
			// counted from its last heartbeat.
			HeartbeatCutoff: 2 * time.Minute,
		},
		ExtractHeader: &pwTypes.ExtractHeaderT{
			IpHeader: "X-Real-IP", // set by nginx, used by the per-IP rate limits
		},
		Cors: &pwTypes.CorsT{
			Enabled:      true,
			RegexOrigins: []string{`http://localhost:\d+`}, // the Vite dev server
		},
		Valkey: &pwTypes.ValkeyT{
			PrimaryAddress: "valkey:6379",
			ReplicaAddress: "valkey:6379",
			Password:       "veryStrongP@ssw0rd",
		},
		Postgres: &pwTypes.PostgresT{
			Host:     "postgres",
			Port:     5432,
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
