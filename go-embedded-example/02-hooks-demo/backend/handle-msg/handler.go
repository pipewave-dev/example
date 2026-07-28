package handlemsg

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/pipewave-dev/go-pkg/core/delivery"
	voAuth "github.com/pipewave-dev/go-pkg/core/domain/value-object/auth"
	wsSv "github.com/pipewave-dev/go-pkg/core/service/websocket"
)

var catFactClient = &http.Client{Timeout: 3 * time.Second}

const catFactAPIURL = "https://catfact.ninja/fact"

const defaultUserID = "default" // For demonstration, everyone is "default" user. In real apps, use actual user ID

const (
	// C2S
	MsgTypeEcho          = "ECHO"
	MsgTypeFireAndForget = "FIRE_AND_FORGET"
	MsgTypeErrorTest     = "ERROR_TEST"
	MsgTypeTestReqRes    = "REQ_RES"
	MsgTypePing          = "PING"

	// S2C
	MsgTypeEchoResponse      = "ECHO_RESPONSE"
	MsgTypeSessionInfoUpdate = "SESSION_INFO_UPDATE"
	MsgTypeCatFact           = "CAT_FACT"
	MsgTypeNeverStopClock    = "NEVER_STOP_CLOCK"
	MsgTypePong              = "PONG"

	//
)

// Handler handles all WebSocket message types for the echo-demo.
type Handler struct {
	pw delivery.ModuleDelivery
}

// New creates a Handler, registers connection lifecycle hooks for user tracking.
func New(pw delivery.ModuleDelivery) *Handler {
	h := &Handler{
		pw: pw,
	}

	pw.Services().OnNewRegister().Register(
		wsSv.OnNewWsKeyName("notifySessionInfo"),
		func(conn wsSv.WebsocketConn) error {
			userID := conn.Auth().UserID
			if userID == "" {
				return nil
			}
			time.AfterFunc(500*time.Millisecond, func() {
				h.notifySessionInfoUpdate(context.Background(), userID)
			}) // Delay slightly to allow the new session to be registered in the service
			return nil
		},
	)

	pw.Services().OnCloseRegister().RegisterAll(func(auth voAuth.WebsocketAuth) {
		if auth.UserID == "" {
			return
		}
		time.AfterFunc(500*time.Millisecond, func() {
			h.notifySessionInfoUpdate(context.Background(), auth.UserID)
		}) // Delay slightly to allow the new session to be registered in the service
	})

	return h
}

// HandleMessage handles incoming client messages and returns the response.
// The SDK automatically sets ResponseToId = request.Id on the outgoing frame.
func (h *Handler) HandleMessage(
	ctx context.Context,
	auth voAuth.WebsocketAuth,
	inputType string,
	data []byte,
) (outputType string, res []byte, err error) {
	switch inputType {

	case MsgTypeEcho:
		// Echo back the exact data with type ECHO_RESPONSE
		return MsgTypeEchoResponse, data, nil

	case MsgTypeFireAndForget:
		// No response; just log
		slog.Info("[FIRE_AND_FORGET]", "userID", auth.UserID, "payload", string(data))
		return "", nil, nil

	case MsgTypeErrorTest:
		// Respond with an error frame (same MsgType, same Id via SDK auto-set)
		return "", nil, errors.New("intentional error from server: " + string(data))

	case MsgTypeTestReqRes:
		msg := string(data)
		waitSec := min(len(msg), 6)
		time.Sleep(time.Duration(waitSec) * time.Second)
		return MsgTypeTestReqRes, []byte("Your request has been processed."), nil

	case MsgTypePing:
		// Respond with PONG, echo the data
		return MsgTypePong, data, nil

	default:
		slog.Warn("[handleMsg] unknown message type", "type", inputType)
		return "", nil, nil
	}
}

// StartBroadcasters starts the MEM_INFO (every 2s) and CAT_FACT (every 3s) server-push goroutines.
func (h *Handler) StartBroadcasters(ctx context.Context) {
	go h.catFactBroadcaster(ctx)
	go h.sendNeverStopClock(ctx)
}

func (h *Handler) catFactBroadcaster(ctx context.Context) {
	ticker := time.NewTicker(10 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		payload := fmt.Sprintf("[Pod:%s][%s] %s", os.Getenv("POD_NAME"), time.Now().Format("15:04:05"), fetchCatFact())
		h.pw.Services().SendToAuthenticated(ctx, MsgTypeCatFact, []byte(payload))
	}
}

func fetchCatFact() string {
	type catFactResponse struct {
		Fact string `json:"fact"`
	}

	const fallbackFact = "Cats can rotate their ears 180 degrees."

	req, err := http.NewRequest(http.MethodGet, catFactAPIURL, nil)
	if err != nil {
		slog.Warn("[catFact] request build failed", "error", err)
		return fallbackFact
	}

	resp, err := catFactClient.Do(req)
	if err != nil {
		slog.Warn("[catFact] request failed", "error", err)
		return fallbackFact
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		bodyPreview, _ := io.ReadAll(io.LimitReader(resp.Body, 256))
		slog.Warn("[catFact] non-200 response", "status", resp.StatusCode, "body", string(bodyPreview))
		return fallbackFact
	}

	var body catFactResponse
	if err := json.NewDecoder(io.LimitReader(resp.Body, 4*1024)).Decode(&body); err != nil {
		slog.Warn("[catFact] decode failed", "error", err)
		return fallbackFact
	}

	fact := strings.TrimSpace(body.Fact)
	if fact == "" {
		slog.Warn("[catFact] empty fact response")
		return fallbackFact
	}

	return fact
}

func (h *Handler) sessionInfoOfDefaultUser(ctx context.Context) string {
	ssinfos, _ := h.pw.Services().GetUserSessions(ctx, defaultUserID)

	sum := strings.Builder{}
	for _, ss := range ssinfos {
		if ss.InstanceID != "" {
			sum.WriteString(
				fmt.Sprintf("%s | %s | %s | %s | %s | %s\n", ss.UserID, ss.InstanceID, ss.HolderID, ss.ConnectionType, ss.Status, ss.ConnectedAt))
		}
	}
	return sum.String()
}

func (h *Handler) notifySessionInfoUpdate(ctx context.Context, userID string) {
	aErr1 := h.pw.Services().SendToUser(
		ctx,
		userID,
		MsgTypeSessionInfoUpdate,
		[]byte(h.sessionInfoOfDefaultUser(ctx)),
	)
	if aErr1 != nil {
		slog.Error("[OnNewRegister.notifySessionInfo] SendToUser failed", "userID", userID, "error", aErr1)
	}
}

func (h *Handler) sendNeverStopClock(ctx context.Context) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		payload := fmt.Sprintf("unix-ts: %d", time.Now().Unix())
		_ = h.pw.Services().SendToUser(ctx, defaultUserID, MsgTypeNeverStopClock, []byte(payload))
	}
}
