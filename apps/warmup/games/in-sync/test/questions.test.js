import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, checkQuestions } from '../app/questions.js';
import { LANGS } from '../app/strings.js';
import { tokens } from '../build.mjs';

test('每個語言的題庫都過檢查', () => checkQuestions(LANGS));

test('送到前端的二選一剛好兩個選項、沒有重複', () => {
  for (const lang of LANGS) {
    const { easy, same, mate } = JSON.parse(tokens({ lang, toScriptJson: JSON.stringify }).questionsJson);
    assert.equal(same.length, QUESTIONS[lang].same.length);
    assert.equal(mate.length, QUESTIONS[lang].mate.length);
    assert.ok(easy.length >= 50);
    assert.ok(easy.every((q) => q.length === 3));
    assert.equal(new Set(easy.map((q) => q[0])).size, easy.length);
  }
});
