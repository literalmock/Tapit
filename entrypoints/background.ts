import { askGroq, draftAnswer, MAX_QUESTIONS, signature, type MatchRequest, type MatchResponse, type Question, type Target } from '@/lib/ai';
import type { DraftRequest, DraftResponse } from '@/lib/draft';
import { anonymize, createMask, draftFacts, tidyDraft } from '@/lib/draft';
import type { FillResult } from '@/lib/fill';
import { isEmpty } from '@/lib/profile';
import { addMatches, loadGroqKey, loadMatches, loadProfile, loadResume, loadSettings, recordMissed, saveAiStatus, saveAnswer, saveSettings } from '@/lib/storage';
import { describe, showToast, type ToastMessage } from '@/lib/toast';

type SaveRequest = { type: 'save-answer'; question: string; answer: string };

const running = new Set<number>();

export default defineBackground(() => {
  // Fires for both the toolbar icon and the keyboard shortcut.
  browser.action.onClicked.addListener(async (tab) => {
    if (tab.id === undefined || running.has(tab.id)) return;
    running.add(tab.id);
    try {
      if (isEmpty(await loadProfile()) && !(await loadResume())) await browser.runtime.openOptionsPage();
      else await fillTab(tab.id);
    } finally {
      running.delete(tab.id);
    }
  });

  browser.runtime.onMessage.addListener((message: MatchRequest | DraftRequest | SaveRequest, sender, sendResponse) => {
    if (message?.type === 'draft') {
      draft(message).then(sendResponse);
      return true;
    }
    if (message?.type === 'save-answer') {
      saveAnswer(message.question, message.answer).then(() => recordMissed([], [message.question])).then(sendResponse);
      return true;
    }
    if (message?.type !== 'match') return;
    matchQuestions(message.questions, async (count) => {
      if (sender.tab?.id === undefined) return;
      await toast(sender.tab.id, { title: `Checking ${count} more with AI…`, detail: '', duration: 20_000 });
    }).then(sendResponse);
    return true; // Keeps the channel open for the async reply.
  });
});

async function fillTab(tabId: number): Promise<void> {
  try {
    const frames = await browser.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ['/filler.js'],
    });
    const results = frames.map((f) => f.result as FillResult | undefined);
    const sum = (key: 'filled' | 'ai' | 'review') => results.reduce((n, r) => n + (r?.[key] ?? 0), 0);
    const [filled, ai, review] = [sum('filled'), sum('ai'), sum('review')];
    const error = results.find((r) => r?.error)?.error;
    const missed = results.flatMap((r) => r?.missed ?? []);
    await recordMissed(missed, results.flatMap((r) => r?.done ?? []));

    await toast(tabId, describe({ filled, ai, review, missed: missed.length, error }));
    await browser.action.setBadgeText({ tabId, text: '' });
  } catch (error) {
    // Chrome blocks extensions on chrome:// pages and the Web Store.
    console.warn('Tapit could not run on this page:', error);
    await browser.action.setBadgeText({ tabId, text: '!' }).catch(() => {});
  }
}

async function matchQuestions(questions: Question[], onAsk: (count: number) => Promise<void>): Promise<MatchResponse> {
  const none: MatchResponse = { targets: questions.map(() => null) };
  try {
    const apiKey = await loadGroqKey();
    if (!apiKey) {
      await saveAiStatus(false, 'Not used, because no key is saved.');
      return none;
    }

    const { answers } = await loadProfile();
    const saved = answers.filter((a) => a.question.trim() && a.answer.trim()).map((a) => a.question);
    const remembered = await loadMatches();
    const recall = (q: Question): Target | undefined => {
      const target = remembered[signature(q)];
      return target && 'question' in target && !saved.includes(target.question) ? undefined : target;
    };

    const toAsk = questions.filter((q) => !recall(q)).slice(0, MAX_QUESTIONS);
    const fresh = new Map<string, Target>();
    let error: string | undefined;
    if (toAsk.length > 0) {
      try {
        await onAsk(toAsk.length);
        const targets = await askGroq(apiKey, toAsk, saved);
        targets.forEach((t, i) => t && fresh.set(signature(toAsk[i]!), t));
        if (fresh.size > 0) await addMatches(Object.fromEntries(fresh));
        await saveAiStatus(true, `Working. Matched ${fresh.size} of ${toAsk.length} unrecognised fields to your details.`);
      } catch (e) {
        error = (e as Error).message;
        await saveAiStatus(false, `${error}.`);
      }
    }
    return { targets: questions.map((q) => recall(q) ?? fresh.get(signature(q)) ?? null), error };
  } catch (e) {
    return { ...none, error: (e as Error).message };
  }
}

async function draft(request: DraftRequest): Promise<DraftResponse> {
  try {
    const apiKey = await loadGroqKey();
    if (!apiKey) return { error: 'Add a Groq key in Options first' };
    if (request.consent) await saveSettings({ draftConsent: true });
    else if (!(await loadSettings()).draftConsent) return { needsConsent: true };

    const profile = await loadProfile();
    const facts = draftFacts(profile);
    if (!facts && !request.note) return { error: 'Save some experience, projects or skills in Options first' };
    const { question, hint, maxLength, note, current } = request;
    const mask = createMask(profile);
    const answer = await draftAnswer(apiKey, {
      question,
      hint,
      maxLength,
      note: note && mask.hide(note),
      current: current && mask.hide(current),
      placeholders: mask.placeholders,
      facts,
      job: anonymize(request.job, profile),
      aboutMe: anonymize(profile.aboutMe, profile),
    });
    // Real details go back in first, because they count towards the box's limit.
    const text = tidyDraft(mask.reveal(answer), maxLength);
    if (!text) return { error: 'Nothing you have saved answers this. Add a note to help' };
    await recordMissed([], [question]);
    return { text };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

async function toast(tabId: number, message: ToastMessage): Promise<void> {
  const image = await fetch(browser.runtime.getURL('/icon/96.png'));
  const icon = btoa(String.fromCharCode(...new Uint8Array(await image.arrayBuffer())));
  await browser.scripting.executeScript({ target: { tabId }, func: showToast, args: [message, icon] });
}
