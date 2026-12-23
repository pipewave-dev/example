package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	pipewave "github.com/pipewave-dev/go-pkg"
	pwTypes "github.com/pipewave-dev/go-pkg/export/types"
)

const (
	// Client -> server.
	MsgTypeEcho          = "ECHO"
	MsgTypeFireAndForget = "FIRE_AND_FORGET"
	MsgTypeErrorTest     = "ERROR_TEST"
	MsgTypeReqRes        = "REQ_RES"
	MsgTypePing          = "PING"

	// Server -> client.
	MsgTypeEchoResponse      = "ECHO_RESPONSE"
	MsgTypePong              = "PONG"
	MsgTypeSessionInfoUpdate = "SESSION_INFO_UPDATE"
	MsgTypeNeverStopClock    = "NEVER_STOP_CLOCK"
)

// The frontend always signs in as this user, so the clock is sent to it.
const demoUserID = "default"

type handler struct {
	pw pipewave.ModuleDelivery
}

// HandleMessage shows the possible outcomes of a client message: a reply, no reply,
// an error, and a slow reply.
func (h *handler) HandleMessage(ctx context.Context, auth pwTypes.WebsocketAuth, inputType string, data []byte) (outputType string, res []byte, err error) {
	switch inputType {
	case MsgTypeEcho:
		return MsgTypeEchoResponse, data, nil

	case MsgTypePing:
		return MsgTypePong, data, nil

	case MsgTypeFireAndForget:
		slog.Info("fire and forget", "user", auth.UserID, "payload", string(data))
		return "", nil, nil // an empty type sends no reply

	case MsgTypeErrorTest:
		// Arrives in usePipewaveError, under the type of the request.
		return "", nil, errors.New("intentional error from server: " + string(data))

	case MsgTypeReqRes:
		// One second per character, at most 6. The browser waits 5 seconds.
		// Replying with the type of the request is what makes sendWaitAck resolve.
		time.Sleep(time.Duration(min(len(data), 6)) * time.Second)
		return MsgTypeReqRes, []byte("Your request has been processed."), nil

	default:
		return "", nil, fmt.Errorf("unsupported message type: %s", inputType)
	}
}

// OnNewConnection runs before a connection is admitted. Returning an error rejects it.
func (h *handler) OnNewConnection(ctx context.Context, auth pwTypes.WebsocketAuth) error {
	h.sessionsChanged(auth)
	return nil
}

// sessionsChanged pushes the list of sessions to all sessions of the user.
func (h *handler) sessionsChanged(auth pwTypes.WebsocketAuth) {
	if auth.IsAnonymous() {
		return
	}
	// The hooks run while the session is still being added or removed. Wait until
	// that is done before reading the list.
	time.AfterFunc(500*time.Millisecond, func() {
		ctx := context.Background()
		sessions, err := h.pw.Services().GetUserSessions(ctx, auth.UserID)
		if err != nil {
			slog.Error("get sessions", "user", auth.UserID, "error", err)
			return
		}
		var list strings.Builder
		for _, s := range sessions {
			fmt.Fprintf(&list, "%s | %s | %s | %s | %s | %s\n",
				s.UserID, s.InstanceID, s.HolderID, s.ConnectionType, s.Status, s.ConnectedAt.Format(time.RFC3339))
		}
		if err := h.pw.Services().SendToUser(ctx, auth.UserID, MsgTypeSessionInfoUpdate, []byte(list.String())); err != nil {
			slog.Error("send session info", "user", auth.UserID, "error", err)
		}
	})
}

// runClock pushes a timestamp every 2 seconds. It never asks which instance holds the
// connection: SendToUser finds it.
func (h *handler) runClock(ctx context.Context) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			payload := fmt.Sprintf("unix-ts: %d", time.Now().Unix())
			if err := h.pw.Services().SendToUser(ctx, demoUserID, MsgTypeNeverStopClock, []byte(payload)); err != nil {
				slog.Error("send clock", "error", err)
			}
		}
	}
}
