"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, CheckCircle2, FileText, History, Info, Lightbulb, LoaderCircle, MessageSquare, Pencil, Reply, RotateCcw, Target, Trash2, X } from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor, sanitizeRichText } from "@/components/ui/rich-text-editor";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CredentialConfirmDialog } from "@/components/shared/credential-confirm-dialog";
import { appToast } from "@/lib/app-toast";
import { formatDate } from "@/lib/date";
import { requestJson } from "@/lib/request";
import type { Paged, User } from "@/types";

const rupiahNumberFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const rupiahCurrencyFormat = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

// Style tab seragam. Garis bawah aktif ikut warna teks aktif (primary).
// after:bottom-0! dipakai supaya garis tidak terpotong oleh wrapper overflow.
const tabTriggerClass = [
  "h-full flex-none cursor-pointer items-center justify-start gap-2 rounded-none px-1 text-sm font-medium",
  "text-muted-foreground hover:text-foreground",
  "data-active:bg-transparent data-active:text-primary data-active:shadow-none",
  "after:inset-x-0 after:bottom-0! after:h-0.5 after:rounded-full after:bg-primary after:opacity-0 data-active:after:opacity-100",
  "[&_svg]:size-4 [&_svg]:shrink-0",
].join(" ");

type IssueDetail = {
  id: string;
  newId: string;
  title: string;
  status: string;
  criticality: string;
  classification: string | null;
  pic: string | null;
  project: string | null;
  description: string;
  evidence: { name: string; size: number; mimeType?: string; storageKey?: string }[];
  createdAt: string;
  createdBy: string | null;
  solution: string;
  rootCause: string;
  hasRepairCost: boolean;
  repairCost: string | null;
  repairCostDetail: string;
  repairMethod: "Vendor" | "Self Service" | null;
  additionalInfoSaved: boolean;
  comments: { id: number; parentCommentId: number | null; author: string; body: string; createdAt: string }[];
  activity: { id: number; actor: string; action: string; detail: string; createdAt: string }[];
};

export function MentionText({ text, users }: { text: string; users: User[] }) {
  const names = users.map((user) => user.Name).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length) return <>{text}</>;
  const pattern = new RegExp(`(^|\\s)(@(?:${names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?=[\\s.,!?;:]|$))`, "gu");
  const content: ReactNode[] = [];
  let offset = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > offset) content.push(text.slice(offset, match.index));
    if (match[1]) content.push(match[1]);
    content.push(<span key={`${match.index}-${match[2]}`} className="inline-flex rounded-md bg-blue-100 px-1.5 py-0.5 font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">{match[2]}</span>);
    offset = pattern.lastIndex;
  }
  if (!content.length) return <>{text}</>;
  content.push(text.slice(offset));
  return <>{content}</>;
}

export function MentionTextarea({ value, onChange, users, placeholder, className, autoFocus, maxLength = 5000 }: {
  value: string;
  onChange: (value: string) => void;
  users: User[];
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  const inputRef = useRef<HTMLDivElement>(null);
  const [mention, setMention] = useState<{ start: number; end: number; query: string } | null>(null);
  const suggestions = mention ? users.filter((user) => user.Name.toLowerCase().includes(mention.query.toLowerCase()) || user.Email.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 6) : [];
  const mentionNames = useMemo(() => users.map((user) => user.Name).filter(Boolean).sort((a, b) => b.length - a.length), [users]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input || input.innerText.replace(/\r/g, "") === value) return;
    const escaped = value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const pattern = mentionNames.length ? new RegExp(`(^|\\s)(@(?:${mentionNames.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?=\\s|$))`, "gu") : null;
    const marked = pattern ? escaped.replace(pattern, '$1<span data-mention="true" class="inline-flex rounded-md bg-blue-100 px-1.5 py-0.5 font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">$2</span>') : escaped;
    input.innerHTML = marked.replace(/\n/g, "<br>");
  }, [value, mentionNames]);

  function textBeforeCaret(input: HTMLDivElement) {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !input.contains(selection.anchorNode)) return { text: input.innerText, caret: input.innerText.length };
    const range = document.createRange();
    range.selectNodeContents(input);
    range.setEnd(selection.anchorNode!, selection.anchorOffset);
    const before = range.toString();
    return { text: input.innerText.replace(/\r/g, ""), caret: before.length };
  }

  function updateMention(text: string, caret: number) {
    const prefix = text.slice(0, caret);
    const match = prefix.match(/(^|\s)@([\p{L}\p{N} .'-]*)$/u);
    setMention(match ? { start: caret - match[2].length - 1, end: caret, query: match[2].trim() } : null);
  }

  function selectUser(user: User) {
    if (!mention) return;
    const { text } = inputRef.current ? textBeforeCaret(inputRef.current) : { text: value };
    const next = `${text.slice(0, mention.start)}@${user.Name} ${text.slice(mention.end)}`;
    onChange(next);
    setMention(null);
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      const caret = mention.start + user.Name.length + 2;
      input.focus();
      const walker = document.createTreeWalker(input, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      let remaining = caret;
      while (node && remaining > (node.textContent?.length ?? 0)) {
        remaining -= node.textContent?.length ?? 0;
        node = walker.nextNode();
      }
      if (node) {
        const range = document.createRange();
        range.setStart(node, Math.min(remaining, node.textContent?.length ?? 0));
        range.collapse(true);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
      }
    });
  }

  return <div className="relative"><div ref={inputRef} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={placeholder ?? "Comment"} data-placeholder={placeholder} autoFocus={autoFocus} className={`${className ?? ""} min-h-20 w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm whitespace-pre-wrap break-words outline-none focus-visible:ring-3 focus-visible:ring-ring/50 empty:before:content-[attr(data-placeholder)] empty:before:text-muted-foreground`} onInput={(event) => { const input = event.currentTarget; const rawText = input.innerText.replace(/\r/g, ""); const text = rawText.slice(0, maxLength); onChange(text); const { caret } = textBeforeCaret(input); updateMention(text, caret); }} onClick={(event) => { const { text, caret } = textBeforeCaret(event.currentTarget); updateMention(text, caret); }} onKeyUp={(event) => { const { text, caret } = textBeforeCaret(event.currentTarget); updateMention(text, caret); }} onBlur={() => window.setTimeout(() => setMention(null), 150)} />{mention && suggestions.length ? <div className="absolute bottom-full left-0 z-30 mb-1 max-h-56 w-full overflow-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg">{suggestions.map((user) => <button type="button" key={user.Id} className="flex w-full cursor-pointer flex-col rounded-md px-3 py-2 text-left hover:bg-muted" onMouseDown={(event) => event.preventDefault()} onClick={() => selectUser(user)}><span className="text-sm font-medium">{user.Name}</span><span className="text-xs text-muted-foreground">{user.Email}</span></button>)}</div> : null}</div>;
}

function fileSize(size: number) {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  if (size >= 1024) return `${Math.round(size / 1024)} KB`;
  return `${size} B`;
}

export function DatabaseIssueDetailPage({ id }: { id: string }) {
  const [issue, setIssue] = useState<IssueDetail | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [solution, setSolution] = useState("");
  const [editingSolution, setEditingSolution] = useState(false);
  const [rootCause, setRootCause] = useState("");
  const [editingRootCause, setEditingRootCause] = useState(false);
  const [hasRepairCost, setHasRepairCost] = useState(false);
  const [repairCost, setRepairCost] = useState("");
  const [repairCostDetail, setRepairCostDetail] = useState("");
  const [repairMethod, setRepairMethod] = useState<"Vendor" | "Self Service" | "">("");
  const [editingAdditionalInfo, setEditingAdditionalInfo] = useState(false);
  const [savingAdditionalInfo, setSavingAdditionalInfo] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [busyCommentId, setBusyCommentId] = useState<number | null>(null);
  const [replyingCommentId, setReplyingCommentId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [savingSolution, setSavingSolution] = useState(false);
  const [savingRootCause, setSavingRootCause] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [selectedEvidence, setSelectedEvidence] = useState<IssueDetail["evidence"][number] | null>(null);
  const [evidenceImageLoading, setEvidenceImageLoading] = useState(false);

  function openEvidencePreview(file: IssueDetail["evidence"][number]) {
    setEvidenceImageLoading(true);
    setSelectedEvidence(file);
  }

  useEffect(() => {
    requestJson<Paged<User>>("/api/users?pageSize=100").then((result) => setUsers(result.data.filter((user) => user.IsActive))).catch(() => setUsers([]));
    requestJson<IssueDetail>(`/api/issues/${encodeURIComponent(id)}`)
      .then((data) => {
        setIssue(data);
        setSolution(data.solution);
        setRootCause(data.rootCause ?? "");
        setHasRepairCost(data.hasRepairCost ?? false);
        setRepairCost(data.repairCost == null ? "" : String(data.repairCost));
        setRepairCostDetail(data.repairCostDetail ?? "");
        setRepairMethod(data.repairMethod ?? "");
      })
      .catch((err) => {
        const message = err instanceof Error ? err.message : "Something went wrong, please try again.";
        setLoadError(message);
        appToast.error({ title: "Failed to load issue", description: message });
      })
      .finally(() => setLoaded(true));
  }, [id]);

  async function postComment() {
    if (!commentText.trim() || postingComment) return;
    setPostingComment(true);
    try {
      const comment = await requestJson<IssueDetail["comments"][number]>(`/api/issues/${encodeURIComponent(id)}`, "POST", { body: commentText });
      setIssue((current) => current ? { ...current, comments: [...current.comments, comment] } : current);
      setCommentText("");
    } catch (err) {
      appToast.error({ title: "Failed to add comment", description: err instanceof Error ? err.message : undefined });
    } finally { setPostingComment(false); }
  }

  async function saveCommentEdit(commentId: number) {
    if (!editingCommentText.trim() || busyCommentId !== null) return;
    setBusyCommentId(commentId);
    try {
      await requestJson(`/api/issues/${encodeURIComponent(id)}/comments/${commentId}`, "PUT", { body: editingCommentText });
      const latest = await requestJson<IssueDetail>(`/api/issues/${encodeURIComponent(id)}`);
      setIssue(latest);
      setEditingCommentId(null);
      setEditingCommentText("");
      appToast.success({ title: "Comment updated" });
    } catch (err) {
      appToast.error({ title: "Failed to update comment", description: err instanceof Error ? err.message : undefined });
    } finally { setBusyCommentId(null); }
  }

  async function deleteComment(commentId: number) {
    if (busyCommentId !== null || !window.confirm("Delete this comment?")) return;
    setBusyCommentId(commentId);
    try {
      await requestJson(`/api/issues/${encodeURIComponent(id)}/comments/${commentId}`, "DELETE");
      const latest = await requestJson<IssueDetail>(`/api/issues/${encodeURIComponent(id)}`);
      setIssue(latest);
      if (editingCommentId === commentId) { setEditingCommentId(null); setEditingCommentText(""); }
      appToast.success({ title: "Comment deleted" });
    } catch (err) {
      appToast.error({ title: "Failed to delete comment", description: err instanceof Error ? err.message : undefined });
    } finally { setBusyCommentId(null); }
  }

  async function postReply(parentCommentId: number) {
    if (!replyText.trim() || postingComment) return;
    setPostingComment(true);
    try {
      await requestJson<IssueDetail["comments"][number]>(`/api/issues/${encodeURIComponent(id)}`, "POST", { body: replyText, parentCommentId });
      const latest = await requestJson<IssueDetail>(`/api/issues/${encodeURIComponent(id)}`);
      setIssue(latest);
      setReplyingCommentId(null);
      setReplyText("");
      appToast.success({ title: "Reply posted" });
    } catch (err) {
      appToast.error({ title: "Failed to post reply", description: err instanceof Error ? err.message : undefined });
    } finally { setPostingComment(false); }
  }

  async function saveSolution() {
    if (savingSolution) return;
    setSavingSolution(true);
    try {
      const richSolution = sanitizeRichText(solution);
      const result = await requestJson<{ Solution: string }>(`/api/issues/${encodeURIComponent(id)}`, "PATCH", { solution: richSolution });
      setSolution(result.Solution);
      setIssue((current) => current ? { ...current, solution: result.Solution } : current);
      setEditingSolution(false);
      appToast.success({ title: "Solution saved" });
    } catch (err) {
      appToast.error({ title: "Failed to save solution", description: err instanceof Error ? err.message : undefined });
    } finally { setSavingSolution(false); }
  }

  async function saveRootCause() {
    if (savingRootCause) return;
    setSavingRootCause(true);
    try {
      const richRootCause = sanitizeRichText(rootCause);
      const result = await requestJson<{ RootCause: string }>(`/api/issues/${encodeURIComponent(id)}`, "PATCH", { rootCause: richRootCause });
      setRootCause(result.RootCause);
      setIssue((current) => current ? { ...current, rootCause: result.RootCause } : current);
      setEditingRootCause(false);
      appToast.success({ title: "Root cause saved" });
    } catch (err) {
      appToast.error({ title: "Failed to save root cause", description: err instanceof Error ? err.message : undefined });
    } finally { setSavingRootCause(false); }
  }

  async function saveAdditionalInfo() {
    if (savingAdditionalInfo) return;
    const parsedCost = Number(repairCost);
    if (hasRepairCost && (!repairCost || !Number.isFinite(parsedCost) || parsedCost < 0)) {
      appToast.error({ title: "Enter a valid repair cost" });
      return;
    }
    setSavingAdditionalInfo(true);
    try {
      const result = await requestJson<{ hasRepairCost: boolean; repairCost: number | null; repairCostDetail: string; repairMethod: "Vendor" | "Self Service" | null; additionalInfoSaved: boolean }>(
        `/api/issues/${encodeURIComponent(id)}`,
        "PATCH",
        { additionalInfo: { hasRepairCost, repairCost: hasRepairCost ? parsedCost : null, repairCostDetail, repairMethod: repairMethod || null } }
      );
      setIssue((current) => current ? { ...current, ...result, repairCost: result.repairCost == null ? null : String(result.repairCost) } : current);
      setRepairCost(result.repairCost == null ? "" : String(result.repairCost));
      setRepairCostDetail(result.repairCostDetail);
      setRepairMethod(result.repairMethod ?? "");
      setEditingAdditionalInfo(false);
      appToast.success({ title: "Additional info saved" });
    } catch (err) {
      appToast.error({ title: "Failed to save additional info", description: err instanceof Error ? err.message : undefined });
    } finally { setSavingAdditionalInfo(false); }
  }

  async function toggleClosed() {
    if (!issue || changingStatus) return;
    const status = issue.status === "Done" ? "Backlog" : "Done";
    if (status === "Done") {
      const missing = [
        !sanitizeRichText(issue.rootCause).replace(/<[^>]*>/g, "").replace(/&nbsp;/gi, " ").trim() ? "Root cause" : null,
        !sanitizeRichText(issue.solution).replace(/<[^>]*>/g, "").replace(/&nbsp;/gi, " ").trim() ? "Solution" : null,
      ].filter(Boolean);
      if (missing.length) {
        appToast.error({ title: `${missing.join(" and ")} ${missing.length === 1 ? "is" : "are"} required`, description: "Save both fields before closing this issue." });
        return;
      }
    }
    setChangingStatus(true);
    try {
      await requestJson(`/api/issues/${encodeURIComponent(id)}`, "PATCH", { status });
      setIssue({ ...issue, status });
      appToast.success({ title: status === "Done" ? "Issue closed" : "Issue re-opened" });
    } catch (err) {
      appToast.error({ title: "Failed to update issue status", description: err instanceof Error ? err.message : undefined });
    } finally { setChangingStatus(false); }
  }

  return (
    <AppShell
      activeNav="issues"
      breadcrumbs={[{ label: "All Issues", href: "/issues" }, { label: issue?.id ?? "Issue detail" }]}
      eyebrow="Issue detail"
      title={issue?.id ?? "Issue detail"}
      toolbar={<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-semibold tracking-tight">Issue details</h2></div><div className="flex flex-wrap items-center gap-2">{issue && issue.status !== "Draft" ? <Button onClick={() => issue.status === "Done" ? toggleClosed() : setConfirmCloseOpen(true)} disabled={changingStatus} variant={issue.status === "Done" ? "outline" : "default"}>{issue.status === "Done" ? <RotateCcw /> : <CheckCircle2 />}{changingStatus ? "Updating..." : issue.status === "Done" ? "Re-open issue" : "Close issue"}</Button> : null}<Button nativeButton={false} render={<Link href="/issues" />} variant="outline"><ArrowLeft /> Back to issues</Button></div></div>}
    >
      {!loaded ? <Card><CardContent className="py-10 text-center text-muted-foreground">Loading issue...</CardContent></Card> : null}
      {loaded && !issue ? <Card><CardHeader><CardTitle>{loadError ? "Failed to load issue" : "Issue not found"}</CardTitle><CardDescription>{loadError ?? "Issue dengan ID tersebut tidak ditemukan."}</CardDescription></CardHeader></Card> : null}
      {issue ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(320px,1fr)]">
          <Card className="lg:col-start-1 lg:row-start-1">
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-center gap-2"><Badge variant={issue.status === "Draft" ? "outline" : "secondary"}>{issue.status}</Badge><Badge variant="outline">{issue.criticality}</Badge></div>
                <CardTitle className="text-2xl">{issue.title || "Untitled draft"}</CardTitle>
                <CardDescription>Created {formatDate(issue.createdAt)}{issue.createdBy ? ` by ${issue.createdBy}` : ""}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <section className="space-y-2"><h3 className="text-sm font-semibold">Description</h3><p className="whitespace-pre-wrap text-sm text-muted-foreground">{issue.description || "No description provided."}</p></section>
                <section className="grid gap-4 border-t pt-4 sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">Issue classification</p><p className="font-medium">{issue.classification || "—"}</p></div><div><p className="text-xs text-muted-foreground">PIC</p><p className="font-medium">{issue.pic || "—"}</p></div><div><p className="text-xs text-muted-foreground">Project</p><p className="font-medium">{issue.project || "—"}</p></div></section>
              </CardContent>
            </Card>
          <Card className="lg:col-start-2 lg:row-start-1"><CardHeader><CardTitle>Evidence</CardTitle><CardDescription>{issue.evidence.length} attached file{issue.evidence.length === 1 ? "" : "s"}</CardDescription></CardHeader><CardContent className="space-y-3">{issue.evidence.length ? issue.evidence.map((file, index) => <button key={`${file.name}-${index}`} type="button" onClick={() => openEvidencePreview(file)} className="flex w-full cursor-pointer items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><FileText className="size-4 shrink-0 text-muted-foreground" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{file.name}</p><p className="text-xs text-muted-foreground">{fileSize(file.size)}</p></div><span className="text-xs text-primary">Preview</span></button>) : <p className="text-sm text-muted-foreground">No evidence attached.</p>}</CardContent></Card>
          <Card className="gap-0 overflow-hidden py-0 lg:col-span-2">
            <Tabs defaultValue="root-cause" className="gap-0">
                <CardHeader className="gap-0 border-b px-5 py-3 pb-0">
                  <div className="overflow-x-auto">
                    <TabsList variant="line" className="h-12 w-max min-w-full items-stretch justify-start gap-6 rounded-none border-0 bg-transparent p-0">
                      <TabsTrigger value="root-cause" className={tabTriggerClass}><Target />Root Cause</TabsTrigger>
                      <TabsTrigger value="solution" className={tabTriggerClass}><Lightbulb />Solution</TabsTrigger>
                      <TabsTrigger value="additional-info" className={tabTriggerClass}><Info />Additional Info</TabsTrigger>
                      <TabsTrigger value="discussion" className={tabTriggerClass}>
                        <MessageSquare />Discussion
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-medium leading-none text-muted-foreground">{issue.comments.length}</span>
                      </TabsTrigger>
                      <TabsTrigger value="activity" className={tabTriggerClass}><History />Activity</TabsTrigger>
                    </TabsList>
                  </div>
                </CardHeader>
                <CardContent className="pt-5 pb-5">
                  <TabsContent value="solution" className="space-y-4">
                    {issue.solution.trim() && !editingSolution ? <div className="rounded-xl border bg-muted/20 p-4 sm:p-5"><div className="solution-content text-sm leading-6 [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5" dangerouslySetInnerHTML={{ __html: sanitizeRichText(solution) }} /><div className="mt-4 flex justify-end border-t pt-3"><Button size="sm" variant="outline" onClick={() => setEditingSolution(true)}><Pencil /> Edit solution</Button></div></div> : <div className="space-y-3"><RichTextEditor value={solution} onChange={setSolution} placeholder="Describe the resolution, workaround, or proposed fix..." /><div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"><span className="text-xs text-muted-foreground">Bold, italic, lists, code blocks, and images up to 1 MB</span><div className="flex gap-2">{issue.solution.trim() ? <Button size="sm" variant="outline" onClick={() => { setSolution(issue.solution); setEditingSolution(false); }} disabled={savingSolution}>Cancel</Button> : null}<Button size="sm" onClick={saveSolution} disabled={savingSolution}>{savingSolution ? "Saving..." : "Save solution"}</Button></div></div></div>}
                  </TabsContent>
                  <TabsContent value="root-cause" className="space-y-4">
                    {issue.rootCause.trim() && !editingRootCause ? <div className="rounded-xl border bg-muted/20 p-4 sm:p-5"><div className="solution-content text-sm leading-6 [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5" dangerouslySetInnerHTML={{ __html: sanitizeRichText(rootCause) }} /><div className="mt-4 flex justify-end border-t pt-3"><Button size="sm" variant="outline" onClick={() => setEditingRootCause(true)}><Pencil /> Edit root cause</Button></div></div> : <div className="space-y-3"><RichTextEditor value={rootCause} onChange={setRootCause} placeholder="Describe the underlying cause of this issue..." /><div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"><span className="text-xs text-muted-foreground">Bold, italic, lists, code blocks, and images up to 1 MB</span><div className="flex gap-2">{issue.rootCause.trim() ? <Button size="sm" variant="outline" onClick={() => { setRootCause(issue.rootCause); setEditingRootCause(false); }} disabled={savingRootCause}>Cancel</Button> : null}<Button size="sm" onClick={saveRootCause} disabled={savingRootCause}>{savingRootCause ? "Saving..." : "Save root cause"}</Button></div></div></div>}
                  </TabsContent>
                  <TabsContent value="additional-info" className="space-y-5">
                    {issue.additionalInfoSaved && !editingAdditionalInfo ? (
                      <div className="rounded-xl border bg-muted/20 p-4 sm:p-5">
                        <div className="grid grid-cols-[130px_minmax(0,1fr)] gap-x-3 gap-y-3">
                          <p className="text-sm font-medium">Repair cost:</p><p className="text-sm">{issue.hasRepairCost ? "Required" : "Not required"}</p>
                          {issue.hasRepairCost ? <>
                            <p className="text-sm font-medium">Amount:</p><p className="text-sm">{issue.repairCost == null ? "—" : rupiahCurrencyFormat.format(Number(issue.repairCost))}</p>
                            {issue.repairCostDetail ? <><p className="text-sm font-medium">Cost details:</p><p className="whitespace-pre-wrap text-sm text-muted-foreground">{issue.repairCostDetail}</p></> : null}
                          </> : null}
                          <p className="text-sm font-medium">Repair method:</p><p className="text-sm">{issue.repairMethod === "Vendor" ? "By Vendor" : issue.repairMethod ?? "—"}</p>
                        </div>
                        <div className="mt-4 flex justify-end border-t pt-3"><Button size="sm" variant="outline" onClick={() => setEditingAdditionalInfo(true)}><Pencil /> Edit additional info</Button></div>
                      </div>
                    ) : (
                      <div className="space-y-5">
                    <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
                      <input type="checkbox" className="size-4 accent-primary" checked={hasRepairCost} onChange={(event) => setHasRepairCost(event.target.checked)} />
                      Does this repair require a cost?
                    </label>
                    {hasRepairCost ? (
                      <div className="space-y-4">
                        <div className="grid gap-2">
                          <label htmlFor="repair-cost" className="text-sm font-medium">Repair cost amount</label>
                          <div className="flex h-9 w-full items-center rounded-md border border-input bg-background shadow-xs focus-within:ring-3 focus-within:ring-ring/50">
                            <span className="px-3 text-sm text-muted-foreground">Rp</span>
                            <input id="repair-cost" type="text" inputMode="numeric" value={repairCost ? rupiahNumberFormat.format(Number(repairCost)) : ""} onChange={(event) => setRepairCost(event.target.value.replace(/\D/g, ""))} className="h-full min-w-0 flex-1 rounded-r-md bg-transparent pr-3 text-sm outline-none" placeholder="0" />
                          </div>
                        </div>
                        <div className="grid gap-2">
                          <label htmlFor="repair-cost-detail" className="text-sm font-medium">Cost details</label>
                          <textarea id="repair-cost-detail" value={repairCostDetail} onChange={(event) => setRepairCostDetail(event.target.value)} rows={4} maxLength={5000} className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50" placeholder="Describe the repair cost..." />
                        </div>
                      </div>
                    ) : null}
                    <fieldset className="space-y-3">
                      <legend className="text-sm font-medium">Repair method</legend>
                      <div className="flex flex-wrap gap-5">
                        {(["Vendor", "Self Service"] as const).map((method) => (
                          <label key={method} className="flex cursor-pointer items-center gap-2 text-sm">
                            <input type="checkbox" className="size-4 accent-primary" checked={repairMethod === method} onChange={() => setRepairMethod(repairMethod === method ? "" : method)} />
                            {method === "Vendor" ? "By Vendor" : "Self Service"}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <div className="flex justify-end border-t pt-4">
                      <div className="flex gap-2">
                        {issue.additionalInfoSaved ? <Button variant="outline" onClick={() => {
                          setHasRepairCost(issue.hasRepairCost);
                          setRepairCost(issue.repairCost ?? "");
                          setRepairCostDetail(issue.repairCostDetail);
                          setRepairMethod(issue.repairMethod ?? "");
                          setEditingAdditionalInfo(false);
                        }} disabled={savingAdditionalInfo}>Cancel</Button> : null}
                        <Button onClick={saveAdditionalInfo} disabled={savingAdditionalInfo}>{savingAdditionalInfo ? "Saving..." : "Save additional info"}</Button>
                      </div>
                    </div>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="discussion" className="space-y-4">
                    <div className="rounded-xl border bg-muted/20 p-3 sm:p-4"><MentionTextarea className="min-h-24 resize-y border-0 bg-transparent p-0 shadow-none focus-visible:ring-0" value={commentText} onChange={setCommentText} users={users} placeholder="Share an update or ask a question..." /><div className="mt-3 flex items-center justify-between border-t pt-3"><span className="text-xs text-muted-foreground">Comments are visible to the issue team.</span><Button size="sm" onClick={postComment} disabled={!commentText.trim() || postingComment}>{postingComment ? "Posting..." : "Post comment"}</Button></div></div>
                    {issue.comments.filter((comment) => !comment.parentCommentId).length ? <div className="space-y-3">{issue.comments.filter((comment) => !comment.parentCommentId).map((comment) => <article key={comment.id} className="rounded-xl border px-4 py-3"><div className="mb-2 flex items-center justify-between gap-3"><p className="text-sm font-semibold">{comment.author}</p><div className="flex items-center gap-2"><time className="text-xs text-muted-foreground">{formatDate(comment.createdAt)}</time><Button type="button" size="icon-sm" variant="ghost" aria-label="Reply to comment" title="Reply" disabled={busyCommentId !== null} onClick={() => { setReplyingCommentId(replyingCommentId === comment.id ? null : comment.id); setReplyText(""); }}><Reply /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label="Edit comment" title="Edit comment" disabled={busyCommentId !== null} onClick={() => { setEditingCommentId(comment.id); setEditingCommentText(comment.body); }}><Pencil /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label="Delete comment" title="Delete comment" disabled={busyCommentId !== null} onClick={() => deleteComment(comment.id)}><Trash2 className="text-destructive" /></Button></div></div>{editingCommentId === comment.id ? <div className="space-y-2"><MentionTextarea autoFocus className="min-h-20 resize-y" value={editingCommentText} onChange={setEditingCommentText} users={users} /><div className="flex justify-end gap-2"><Button type="button" size="sm" variant="outline" onClick={() => { setEditingCommentId(null); setEditingCommentText(""); }}><X />Cancel</Button><Button type="button" size="sm" disabled={!editingCommentText.trim() || busyCommentId === comment.id} onClick={() => saveCommentEdit(comment.id)}>{busyCommentId === comment.id ? "Saving..." : <><Check />Save</>}</Button></div></div> : <p className="whitespace-pre-wrap text-sm leading-6"><MentionText text={comment.body} users={users} /></p>}{issue.comments.filter((reply) => reply.parentCommentId === comment.id).map((reply) => <div key={reply.id} className="ml-5 mt-3 rounded-lg border-l-2 bg-muted/30 px-3 py-2"><div className="mb-1 flex items-center justify-between gap-2"><p className="text-xs font-medium">{reply.author}</p><div className="flex items-center gap-1"><time className="text-xs text-muted-foreground">{formatDate(reply.createdAt)}</time><Button type="button" size="icon-sm" variant="ghost" aria-label="Edit reply" disabled={busyCommentId !== null} onClick={() => { setEditingCommentId(reply.id); setEditingCommentText(reply.body); }}><Pencil /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label="Delete reply" disabled={busyCommentId !== null} onClick={() => deleteComment(reply.id)}><Trash2 className="text-destructive" /></Button></div></div>{editingCommentId === reply.id ? <div className="space-y-2"><MentionTextarea autoFocus className="min-h-20 resize-y" value={editingCommentText} onChange={setEditingCommentText} users={users} /><div className="flex justify-end gap-2"><Button type="button" size="sm" variant="outline" onClick={() => { setEditingCommentId(null); setEditingCommentText(""); }}>Cancel</Button><Button type="button" size="sm" disabled={!editingCommentText.trim() || busyCommentId === reply.id} onClick={() => saveCommentEdit(reply.id)}>{busyCommentId === reply.id ? "Saving..." : <><Check />Save</>}</Button></div></div> : <p className="whitespace-pre-wrap text-sm leading-6"><MentionText text={reply.body} users={users} /></p>}</div>)}{replyingCommentId === comment.id ? <div className="ml-5 mt-3 space-y-2 border-l-2 pl-3"><MentionTextarea autoFocus className="min-h-20 resize-y" value={replyText} onChange={setReplyText} users={users} placeholder={`Reply to ${comment.author}...`} /><div className="flex justify-end gap-2"><Button type="button" size="sm" variant="outline" onClick={() => { setReplyingCommentId(null); setReplyText(""); }}>Cancel</Button><Button type="button" size="sm" disabled={!replyText.trim() || postingComment} onClick={() => postReply(comment.id)}>{postingComment ? "Posting..." : <><Reply />Post reply</>}</Button></div></div> : null}</article>)}</div> : <div className="rounded-xl border border-dashed px-4 py-8 text-center"><MessageSquare className="mx-auto mb-2 size-5 text-muted-foreground" /><p className="text-sm font-medium">No discussion yet</p><p className="mt-1 text-xs text-muted-foreground">Be the first to share an update.</p></div>}
                  </TabsContent>
                  <TabsContent value="activity" className="space-y-3">{issue.activity.length ? <ol className="ml-2 border-l border-border">{issue.activity.map((event, index) => <li key={event.id} className={`relative pb-6 pl-6 ${index === issue.activity.length - 1 ? "pb-0" : ""}`}><span className="absolute top-1 left-[-5px] size-2.5 rounded-full border-2 border-background bg-primary" /><div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"><p className="text-sm font-semibold">{event.action}<span className="ml-2 font-normal text-muted-foreground">by {event.actor}</span></p><time className="shrink-0 text-xs text-muted-foreground">{formatDate(event.createdAt)}</time></div>{event.detail ? <p className="mt-1 text-sm text-muted-foreground">{event.detail}</p> : null}</li>)}</ol> : <div className="py-8 text-center text-muted-foreground"><History className="mx-auto mb-2 size-5" /><p className="text-sm font-medium">No activity yet</p></div>}</TabsContent>

                </CardContent>
              </Tabs>
          </Card>
        </div>
      ) : null}
      <Dialog open={Boolean(selectedEvidence)} onOpenChange={(open) => { if (!open) { setSelectedEvidence(null); setEvidenceImageLoading(false); } }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedEvidence?.name ?? "Evidence preview"}</DialogTitle>
            <DialogDescription>{selectedEvidence ? `${fileSize(selectedEvidence.size)} · Evidence file` : "Preview evidence"}</DialogDescription>
          </DialogHeader>
          {selectedEvidence?.storageKey && issue ? (() => {
            const fileUrl = `/api/issues/${encodeURIComponent(id)}/evidence/${issue.evidence.indexOf(selectedEvidence)}`;
            const image = selectedEvidence.mimeType?.startsWith("image/") ?? /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(selectedEvidence.name);
            const pdf = selectedEvidence.mimeType === "application/pdf" || /\.pdf$/i.test(selectedEvidence.name);
            if (image) return <div className="relative flex max-h-[70vh] min-h-64 items-center justify-center overflow-auto rounded-lg bg-muted/20 p-2">{evidenceImageLoading ? <LoaderCircle aria-label="Loading image" className="absolute size-8 animate-spin text-muted-foreground" /> : null}<img src={fileUrl} alt={selectedEvidence.name} onLoad={() => setEvidenceImageLoading(false)} onError={() => setEvidenceImageLoading(false)} className={`max-h-[65vh] max-w-full object-contain ${evidenceImageLoading ? "invisible" : ""}`} /></div>;
            if (pdf) return <iframe title={selectedEvidence.name} src={fileUrl} className="h-[70vh] w-full rounded-lg border" />;
            return <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/20 p-6 text-center"><FileText className="size-10 text-muted-foreground" /><p className="text-sm font-medium">Preview is unavailable for this file type.</p><Button nativeButton={false} render={<a href={fileUrl} target="_blank" rel="noreferrer" />} variant="outline">Open evidence file</Button></div>;
          })() : <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/20 p-6 text-center"><FileText className="size-10 text-muted-foreground" /><p className="text-sm text-muted-foreground">The original file is unavailable for this older evidence entry.</p></div>}
        </DialogContent>
      </Dialog>
      <CredentialConfirmDialog open={confirmCloseOpen} onOpenChange={setConfirmCloseOpen} actionLabel="Close issue" onVerified={toggleClosed} />
    </AppShell>
  );
}
