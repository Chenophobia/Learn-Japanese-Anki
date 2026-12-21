import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildLearnerNote,
  buildPartnerInstructions,
  createSentenceSplitter,
  splitCompleteText,
  TALK_TOPICS,
  talkTopicById,
} from "../../src/shared/talk.ts";

describe("buildPartnerInstructions", () => {
  it("states every point the ticket requires, for every topic", () => {
    for (const topic of TALK_TOPICS) {
      const text = buildPartnerInstructions(topic);
      assert.match(text, /です.?ます|polite/i);
      assert.match(text, /N4/);
      assert.match(text, /one or two short sentences/i);
      assert.match(text, /end your reply with a question/i);
      assert.match(text, new RegExp(topic.situation.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match(text, /at most one new word/i);
      assert.match(text, /not lecture/i);
      assert.match(text, /repeat it back correctly/i);
      assert.match(text, /ask them to say it again/i);
      assert.match(text, /no romaji, no English, no lists, no markup, no emoji/i);
    }
  });

  it("gives the same text byte for byte given the same topic", () => {
    const topic = talkTopicById("restaurant");
    assert.strictEqual(buildPartnerInstructions(topic), buildPartnerInstructions(topic));
  });

  it("names the chosen topic, not another one", () => {
    const text = buildPartnerInstructions(talkTopicById("shopping"));
    assert.match(text, /shopping for something in a store/);
    assert.doesNotMatch(text, /asking someone for directions/);
  });
});

describe("buildLearnerNote", () => {
  it("lists every known word with its kind", () => {
    const note = buildLearnerNote([
      { kind: "vocab", text: "水" },
      { kind: "grammar", text: "〜ている" },
    ]);
    assert.match(note, /水 \(vocab\)/);
    assert.match(note, /〜ている \(grammar\)/);
  });

  it("says plainly when nothing is known yet", () => {
    assert.match(buildLearnerNote([]), /has not yet learned/);
  });

  it("gives the same text byte for byte given the same words", () => {
    const words = [{ kind: "vocab" as const, text: "食べる" }];
    assert.strictEqual(buildLearnerNote(words), buildLearnerNote(words));
  });
});

describe("createSentenceSplitter", () => {
  it("holds a sentence back until its closing mark arrives, even split across pieces", () => {
    const splitter = createSentenceSplitter();
    assert.deepEqual(splitter.push("こんにちは"), []);
    assert.equal(splitter.peek(), "こんにちは");
    assert.deepEqual(splitter.push("。"), ["こんにちは。"]);
    assert.equal(splitter.peek(), "");
  });

  it("returns every complete sentence found in one piece", () => {
    const splitter = createSentenceSplitter();
    assert.deepEqual(splitter.push("元気ですか。はい、元気です。"), [
      "元気ですか。",
      "はい、元気です。",
    ]);
  });

  it("splits on ! ? and a line break too", () => {
    const splitter = createSentenceSplitter();
    assert.deepEqual(splitter.push("すごい!本当?\nやった。"), ["すごい!", "本当?", "やった。"]);
  });

  it("flushes a reply with no closing mark as one final sentence", () => {
    const splitter = createSentenceSplitter();
    assert.deepEqual(splitter.push("ありがとう"), []);
    assert.equal(splitter.flush(), "ありがとう");
    assert.equal(splitter.flush(), null);
  });

  it("keeps a quotation and what follows it as one unit", () => {
    const splitter = createSentenceSplitter();
    assert.deepEqual(splitter.push("彼は「そうですか。」と言いました。"), [
      "彼は「そうですか。」と言いました。",
    ]);
  });
});

describe("splitCompleteText", () => {
  it("splits a finished reply into its sentences", () => {
    assert.deepEqual(splitCompleteText("元気ですか。はい、元気です。"), [
      "元気ですか。",
      "はい、元気です。",
    ]);
  });

  it("includes a trailing fragment with no closing mark", () => {
    assert.deepEqual(splitCompleteText("そうですね。ありがとう"), ["そうですね。", "ありがとう"]);
  });
});
