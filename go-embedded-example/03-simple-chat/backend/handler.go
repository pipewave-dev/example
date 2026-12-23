package main

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	pipewave "github.com/pipewave-dev/go-pkg"
	pwTypes "github.com/pipewave-dev/go-pkg/export/types"
	"github.com/vmihailenco/msgpack/v5"
)

const (
	// Client -> server. CHAT_SEND_MSG is also the type of its reply, see sendMessage.
	MsgTypeSend   = "CHAT_SEND_MSG"
	MsgTypeTyping = "CHAT_TYPING"

	// Server -> client.
	MsgTypeIncoming   = "CHAT_INCOMING_MSG"
	MsgTypeUserTyping = "CHAT_USER_TYPING"
)

type (
	SendRequest struct {
		ToUserID string `msgpack:"to_user_id"`
		Content  string `msgpack:"content"`
	}
	SendReply struct {
		OK     bool   `msgpack:"ok"`
		Reason string `msgpack:"reason"` // why it failed, empty when OK
	}
	IncomingMessage struct {
		FromUserID string `msgpack:"from_user_id"`
		Content    string `msgpack:"content"`
		Timestamp  int64  `msgpack:"timestamp"` // Unix seconds
	}
	TypingRequest struct {
		ToUserID string `msgpack:"to_user_id"`
	}
	UserTyping struct {
		FromUserID string `msgpack:"from_user_id"`
	}
)

type chatHandler struct {
	pw pipewave.ModuleDelivery // used to push messages to other users
}

func (h *chatHandler) HandleMessage(ctx context.Context, auth pwTypes.WebsocketAuth, inputType string, data []byte) (outputType string, res []byte, err error) {
	switch inputType {
	case MsgTypeSend:
		// Reply with the type of the request. The browser waits with sendWaitAck,
		// which only accepts a reply of the same type.
		reply := h.sendMessage(ctx, auth.UserID, data)
		return MsgTypeSend, encode(reply), nil

	case MsgTypeTyping:
		h.forwardTyping(ctx, auth.UserID, data)
		return "", nil, nil // no reply

	default:
		return "", nil, fmt.Errorf("unsupported message type: %s", inputType)
	}
}

func (h *chatHandler) sendMessage(ctx context.Context, from string, data []byte) SendReply {
	var req SendRequest
	if err := msgpack.Unmarshal(data, &req); err != nil {
		return SendReply{Reason: "invalid payload"}
	}

	// A user counts as online until about a minute after the last heartbeat, because
	// Pipewave keeps messages that long for a session that reconnects.
	online, err := h.pw.Services().CheckOnline(ctx, req.ToUserID)
	if err != nil {
		slog.Error("check online", "error", err)
		return SendReply{Reason: "server error"}
	}
	if !online {
		// A real application would store the message here and deliver it later.
		return SendReply{Reason: req.ToUserID + " is offline"}
	}

	// Reaches every session of the user, on whichever instance holds it.
	err = h.pw.Services().SendToUser(ctx, req.ToUserID, MsgTypeIncoming, encode(IncomingMessage{
		FromUserID: from, // from the verified token, never from the payload
		Content:    req.Content,
		Timestamp:  time.Now().Unix(),
	}))
	if err != nil {
		slog.Error("send to user", "error", err)
		return SendReply{Reason: "server error"}
	}
	return SendReply{OK: true}
}

func (h *chatHandler) forwardTyping(ctx context.Context, from string, data []byte) {
	var req TypingRequest
	if err := msgpack.Unmarshal(data, &req); err != nil {
		return
	}
	// Losing a typing hint is harmless, so an error is only logged.
	if err := h.pw.Services().SendToUser(ctx, req.ToUserID, MsgTypeUserTyping, encode(UserTyping{FromUserID: from})); err != nil {
		slog.Error("send typing", "error", err)
	}
}

func encode(v any) []byte {
	b, err := msgpack.Marshal(v)
	if err != nil {
		panic(err) // only possible for types msgpack cannot encode
	}
	return b
}
