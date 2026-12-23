import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CALL_END_LINES,
  formatCallTime,
  meansNoCredit,
  microphoneEnd,
  parseCallEvent,
  reachedLimit,
} from "../../src/shared/call.ts";

const MINUTE = 60_000;

describe("reachedLimit", () => {
  it("lets a call run while somebody keeps speaking", () => {
    const now = 30 * MINUTE - 1;
    assert.equal(reachedLimit({ now, startedAt: 0, lastSpokenAt: now - 2 * MINUTE + 1 }), null);
  });

  it("ends a call 30 minutes after it started, even while somebody speaks", () => {
    const now = 30 * MINUTE;
    assert.equal(reachedLimit({ now, startedAt: 0, lastSpokenAt: now }), "time-limit");
  });

  it("ends a call 2 minutes after anyone last spoke", () => {
    assert.equal(
      reachedLimit({ now: 5 * MINUTE, startedAt: 0, lastSpokenAt: 3 * MINUTE }),
      "silence",
    );
  });
});

describe("microphoneEnd", () => {
  it("gives each cause the browser names its own ending", () => {
    const names = ["NotAllowedError", "NotFoundError", "NotReadableError"];
    assert.deepEqual(
      names.map((name) => microphoneEnd(new DOMException("", name))),
      ["mic-refused", "mic-missing", "mic-busy"],
    );
  });

  it("does not call a microphone blocked when the cause is something else", () => {
    assert.equal(microphoneEnd(new DOMException("", "AbortError")), "mic-failed");
    assert.equal(microphoneEnd("broken"), "mic-failed");
  });
});

describe("formatCallTime", () => {
  it("shows minutes and two-digit seconds", () => {
    assert.deepEqual([0, 5, 65, 1800].map(formatCallTime), ["0:00", "0:05", "1:05", "30:00"]);
  });
});

describe("CALL_END_LINES", () => {
  it("gives every ending its own single line, and hanging up none", () => {
    const lines = Object.values(CALL_END_LINES).filter((line) => line !== null);
    assert.equal(CALL_END_LINES["hung-up"], null);
    assert.equal(new Set(lines).size, Object.keys(CALL_END_LINES).length - 1);
    assert.ok(lines.every((line) => !line.includes("\n")));
  });
});

describe("parseCallEvent", () => {
  it("reads the events the call reacts to", () => {
    assert.deepEqual(
      parseCallEvent(
        JSON.stringify({
          type: "session.delegation.created",
          event_id: "e1",
          delegation: { id: "d1", type: "delegation", target: "client" },
        }),
      ),
      { type: "session.delegation.created", delegation: { id: "d1" } },
    );
  });

  it("ignores an event it does not know", () => {
    assert.equal(parseCallEvent('{"type":"session.usage.updated"}'), null);
  });

  it("ignores a message that is not JSON", () => {
    assert.equal(parseCallEvent("not json {"), null);
  });
});

describe("meansNoCredit", () => {
  it("recognises the quota error by its code or its type, and nothing else", () => {
    assert.ok(meansNoCredit({ code: "insufficient_quota" }));
    assert.ok(meansNoCredit({ code: null, type: "insufficient_quota" }));
    assert.ok(!meansNoCredit({ code: "rate_limit_exceeded", type: "requests" }));
  });
});
