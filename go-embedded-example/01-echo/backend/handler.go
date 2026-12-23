package main

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	pwTypes "github.com/pipewave-dev/go-pkg/export/types"
)

const (
	MsgTypeEchoReq = "ECHO_REQ" // client -> server
	MsgTypeEchoRes = "ECHO_RES" // server -> client
)

type echoHandler struct{}

// HandleMessage runs for every message a client sends. The payload is opaque
// bytes: Pipewave never looks inside, so use any encoding you like. This example
// uses plain text.
//
// Whatever you return is sent back to the same session. Return an empty
// outputType to send nothing.
func (echoHandler) HandleMessage(ctx context.Context, auth pwTypes.WebsocketAuth, inputType string, data []byte) (outputType string, res []byte, err error) {
	switch inputType {
	case MsgTypeEchoReq:
		slog.Info("echo request", "user", auth.UserID, "message", string(data))
		reply := fmt.Sprintf("Got [%s] at %s", data, time.Now().Format(time.TimeOnly))
		return MsgTypeEchoRes, []byte(reply), nil

	default:
		// The error text reaches the client, so never put internal details in it.
		return "", nil, fmt.Errorf("unsupported message type: %s", inputType)
	}
}
