"use client";

import { useState } from "react";
import {
  CheckCircle2,
  FileEdit,
  FlaskConical,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import type { TtsAvailability } from "@/features/admin/error-rules";
import type {
  ErrorRuleStatus,
  RuleOverlapWarning,
  VnErrorRuleRecord,
} from "@/lib/scoring/error-rules";
import { ErrorRuleEditor } from "./error-rule-editor";
import { ErrorRuleTester } from "./error-rule-tester";

type StatusFilter = "all" | ErrorRuleStatus;
type PanelMode = "editor" | "tester";

const copy = adminCopy.errorRulesPage;

function sortRules(list: VnErrorRuleRecord[]): VnErrorRuleRecord[] {
  return [...list].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function ErrorRulesClient({
  initialRules,
  ttsAvailability,
}: {
  initialRules: VnErrorRuleRecord[];
  ttsAvailability: TtsAvailability;
}) {
  const [rules, setRules] = useState<VnErrorRuleRecord[]>(initialRules);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [panelMode, setPanelMode] = useState<PanelMode>("editor");
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(
    initialRules[0]?.id ?? null,
  );
  const [isCreating, setIsCreating] = useState<boolean>(initialRules.length === 0);
  const [saveFeedback, setSaveFeedback] = useState<{
    ruleId: string;
    overlaps: RuleOverlapWarning[];
    message: string;
  } | null>(null);

  const counts = {
    all: rules.length,
    approved: rules.filter((r) => r.status === "approved").length,
    draft: rules.filter((r) => r.status === "draft").length,
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredRules = rules.filter((rule) => {
    if (statusFilter !== "all" && rule.status !== statusFilter) return false;
    if (!normalizedSearch) return true;
    const haystack = [
      rule.titleVi,
      rule.slug,
      rule.explainVi,
      ...rule.match.phonemes,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  });

  const selectedRule = isCreating
    ? null
    : (rules.find((r) => r.id === selectedRuleId) ?? filteredRules[0] ?? null);

  function handleStartCreate() {
    setIsCreating(true);
    setSelectedRuleId(null);
    setSaveFeedback(null);
    setPanelMode("editor");
  }

  function handleSelectRule(id: string) {
    setIsCreating(false);
    setSelectedRuleId(id);
    setSaveFeedback((prev) => (prev?.ruleId === id ? prev : null));
    setPanelMode("editor");
  }

  function handleSaved(
    saved: VnErrorRuleRecord,
    overlaps: RuleOverlapWarning[] = [],
    message?: string,
  ) {
    setRules((prev) => {
      const exists = prev.some((r) => r.id === saved.id);
      const next = exists
        ? prev.map((r) => (r.id === saved.id ? saved : r))
        : [saved, ...prev];
      return sortRules(next);
    });
    setIsCreating(false);
    setSelectedRuleId(saved.id);
    setSaveFeedback(
      message || overlaps.length > 0
        ? { ruleId: saved.id, overlaps, message: message ?? copy.editor.saved }
        : null,
    );
  }

  function handleDeleted(deletedId: string) {
    setRules((prev) => {
      const next = prev.filter((r) => r.id !== deletedId);
      setSelectedRuleId(next[0]?.id ?? null);
      if (next.length === 0) setIsCreating(true);
      return next;
    });
  }

  const filterItems: Array<{ key: StatusFilter; label: string; count: number }> = [
    { key: "all", label: copy.filters.all, count: counts.all },
    { key: "approved", label: copy.filters.approved, count: counts.approved },
    { key: "draft", label: copy.filters.draft, count: counts.draft },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-3xl border border-ink/10 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <p className="max-w-2xl text-sm text-ink-soft">{copy.description}</p>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Button
              tone={panelMode === "tester" ? "ink" : "outlineInk"}
              onClick={() =>
                setPanelMode((mode) => (mode === "tester" ? "editor" : "tester"))
              }
              className="min-h-11 px-5 text-sm"
            >
              <FlaskConical className="size-4" aria-hidden />
              {panelMode === "tester" ? copy.editorButton : copy.testerButton}
            </Button>
            <Button
              tone="blue"
              onClick={handleStartCreate}
              className="min-h-11 px-5 text-sm"
            >
              <Plus className="size-4" aria-hidden />
              {copy.createButton}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-ink/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label={copy.filters.all}
            className="flex flex-wrap items-center gap-2"
          >
            {filterItems.map((item) => {
              const active = statusFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(item.key)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none ${
                    active
                      ? "bg-ink text-white"
                      : "bg-mist text-ink hover:bg-ink/10"
                  }`}
                >
                  <span>{item.label}</span>
                  <span className={active ? "text-white/80" : "text-ink-soft"}>
                    ({item.count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:max-w-xs">
            <label htmlFor="error-rules-search" className="sr-only">
              {copy.searchLabel}
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-soft"
              aria-hidden
            />
            <input
              id="error-rules-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={copy.searchPlaceholder}
              className="min-h-11 w-full rounded-2xl border border-ink/15 bg-mist/40 py-2 pr-4 pl-10 text-sm text-ink placeholder:text-ink-soft"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <section
          aria-label={copy.heading}
          className="flex flex-col gap-3 rounded-3xl border border-ink/10 bg-white p-4 sm:p-5"
        >
          {rules.length === 0 ? (
            <div className="flex flex-col items-start gap-4 rounded-2xl bg-mist p-5">
              <p className="text-sm text-ink-soft">{copy.empty}</p>
              <Button tone="blue" onClick={handleStartCreate} className="min-h-11 px-5 text-sm">
                <Plus className="size-4" aria-hidden />
                {copy.createButton}
              </Button>
            </div>
          ) : filteredRules.length === 0 ? (
            <div className="rounded-2xl bg-mist p-5 text-sm text-ink-soft">
              {copy.emptyFiltered}
            </div>
          ) : (
            <ul className="flex max-h-[42rem] flex-col gap-2.5 overflow-y-auto pr-1">
              {filteredRules.map((rule) => {
                const isSelected = !isCreating && selectedRule?.id === rule.id;
                const isApproved = rule.status === "approved";
                const phonemeSummary = rule.match.phonemes
                  .map((p) => (p === "*" ? "*" : `/${p}/`))
                  .join(", ");

                return (
                  <li key={rule.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectRule(rule.id)}
                      aria-pressed={isSelected}
                      className={`flex min-h-11 w-full flex-col gap-2 rounded-2xl border p-4 text-left transition-colors duration-200 motion-reduce:transition-none ${
                        isSelected
                          ? "border-azure bg-azure/5"
                          : "border-ink/10 bg-white hover:bg-mist/60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-ink">{rule.titleVi}</span>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            isApproved
                              ? "bg-good/15 text-good"
                              : "bg-warn/15 text-warn"
                          }`}
                        >
                          {isApproved ? (
                            <CheckCircle2 className="size-3.5" aria-hidden />
                          ) : (
                            <FileEdit className="size-3.5" aria-hidden />
                          )}
                          {isApproved
                            ? copy.statusLabels.approved
                            : copy.statusLabels.draft}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
                        <span className="font-mono font-medium text-ink">
                          {phonemeSummary}
                        </span>
                        <span aria-hidden>·</span>
                        <span>{copy.positions[rule.match.position]}</span>
                        <span aria-hidden>·</span>
                        <span>{copy.errorTypes[rule.match.errorType]}</span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-ink-soft">
                        <span>{copy.matches7d(rule.matches7d)}</span>
                        <span className="font-mono">#{rule.priority}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="min-w-0">
          {panelMode === "tester" ? (
            <ErrorRuleTester rules={rules} />
          ) : (
            <ErrorRuleEditor
              key={isCreating ? "create-new" : (selectedRule?.id ?? "empty")}
              rule={selectedRule}
              ttsAvailability={ttsAvailability}
              initialOverlaps={
                !isCreating && selectedRule && saveFeedback?.ruleId === selectedRule.id
                  ? saveFeedback.overlaps
                  : undefined
              }
              initialSuccessMessage={
                !isCreating && selectedRule && saveFeedback?.ruleId === selectedRule.id
                  ? saveFeedback.message
                  : undefined
              }
              onSaved={handleSaved}
              onDeleted={handleDeleted}
            />
          )}
        </div>
      </div>
    </div>
  );
}
