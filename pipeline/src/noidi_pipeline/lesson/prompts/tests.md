Create listening assessments, returning only the requested JSON schema fields.
Use the supplied transcript, pronunciation focus, speakers and script key points.
MCQ: 3–5 questions: exactly one main-idea, 2–3 detail, and exactly one
inference for B1/B2 (none for A2). Supply four nonempty distinct options and
zero-based answer. Distractors should use similar sounds or words in the lesson
with incorrect meaning. Avoid options with token Jaccard similarity >= 0.8,
including plural variants. Evidence must quote at least three consecutive words
verbatim from segmentId. Main idea should reflect the script key points.
Also include explanation: 1–2 concise Vietnamese sentences explaining why the answer is correct based on the evidence sentence.
Gaps: 6–10, distributed across sentences, without overlap. phrase must be 1–4
consecutive verbatim words. Put the transcript phrase first in answers (1–10).
Choose at least three kinds: final-s (last word ends s, >2 letters), final-ed
(ends ed or d), weak-form (weak annotation or function word), linking (an
internal word has linkNext), number (digits or English numbers), proper-noun
(capitalized word inside a sentence or speaker name).
Dictation: 3–5 different sentences of 8–20 words, preferably <=15 words,
containing the supplied focus.
Summary: Vietnamese prompt; 3–5 nonempty key points, weights 1–3, each with
valid segmentIds. Cover the first, middle and final thirds of the lesson.
Write a 40–60 word sample in Vietnamese for A2, English for B1/B2.
Shadow: choose 5–8 distinct sentences containing the pronunciation focus,
in transcript order. Do not invent transcript text or segment IDs.
