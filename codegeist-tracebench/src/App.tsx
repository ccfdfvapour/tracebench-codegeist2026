import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Activity, ArrowDownToLine, ArrowRight, ArrowUpRight, Beaker, BookOpen, Check, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, ClipboardCheck, Copy, Database, FileCheck2, FileJson2, Fingerprint, FlaskConical, GitBranch, Info, Layers3, Link2, ListChecks, LoaderCircle, Plus, Search, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, TriangleAlert, Upload, X, XCircle } from 'lucide-react';
import { compareRuns, contentHash, DEFAULT_POLICY, formatValue, makeMarkdown, makePacket, mergeRuns, parseImport } from './core/evidence';
import type { Check as AuditCheck, Comparison, Policy, Run } from './core/evidence';
import { DEMO_ISSUES, DEMO_RUNS } from './data/demo';
import IRIS_MANIFESTS from '../benchmarks/iris/output/manifests.json';
import CloudEvidence from './host/CloudEvidence';
import type { DecisionPacket, JiraSession } from './host/client';

type Page = 'review' | 'library' | 'packet' | 'methods';
const STORAGE_KEY = 'tracebench.evidence.v1';
function initialWorkspace(cloudMode: boolean): { runs: Run[]; error: string } {
  if (cloudMode) return { runs: structuredClone(DEMO_RUNS), error: '' };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return { runs: raw ? parseImport(raw) : structuredClone(DEMO_RUNS), error: '' };
  } catch {
    return { runs: structuredClone(DEMO_RUNS), error: 'Saved workspace could not be read. Example data is shown; the saved record has not been changed.' };
  }
}
const stateLabel = (state: Comparison['state']) => ({ ready: 'Review-ready', blocked: 'Blocked', 'needs-evidence': 'Needs evidence' })[state];
function Badge({ state, children }: { state: Comparison['state'] | 'neutral'; children?: ReactNode }) {
  return <span className={`badge ${state}`}><span className="status-dot" />{children || (state !== 'neutral' ? stateLabel(state) : 'Evidence')}</span>;
}
function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function IconStatus({ level }: { level: AuditCheck['level'] }) {
  const Icon = level === 'pass' ? CheckCircle2 : level === 'warning' ? TriangleAlert : XCircle;
  return <Icon size={17} className={`check-icon ${level}`} />;
}

export default function App({ host }: { host?: JiraSession }) {
  const [initial] = useState(() => initialWorkspace(Boolean(host)));
  const [runs, setRuns] = useState<Run[]>(initial.runs);
  const runsRef = useRef(runs); runsRef.current = runs;
  const [loadedPacketContext, setLoadedPacketContext] = useState<{ fingerprint: string; issueKey: string } | null>(null);
  const [page, setPage] = useState<Page>('review');
  const [baselineId, setBaselineId] = useState(initial.runs[0].id);
  const [candidateId, setCandidateId] = useState(initial.runs[1]?.id || initial.runs[0].id);
  const [policy, setPolicy] = useState<Policy>(DEFAULT_POLICY);
  const [message, setMessage] = useState(initial.error);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [showPolicy, setShowPolicy] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [expanded, setExpanded] = useState<string | null>('samples');
  const [importing, setImporting] = useState(false);
  const [detailRun, setDetailRun] = useState<Run | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const base = runs.find(r => r.id === baselineId) || runs[0];
  const candidate = runs.find(r => r.id === candidateId) || runs[0];
  const review = useMemo(() => compareRuns(base, candidate, policy), [base, candidate, policy]);
  const issue = DEMO_ISSUES.find(i => i.runId === candidate.id);
  const issueKey = host?.issue.key ?? issue?.key;
  const packetIssueKey = loadedPacketContext?.fingerprint === review.fingerprint ? loadedPacketContext.issueKey : issueKey;
  const markdown = useMemo(() => makeMarkdown(base, candidate, review, packetIssueKey), [base, candidate, review, packetIssueKey]);
  const blockedChecks = review.checks.filter(c => c.level === 'block');
  const openChecks = review.checks.filter(c => c.level !== 'pass');
  const passedCount = review.checks.filter(c => c.level === 'pass').length;

  const notify = (text: string, isError = false) => { setMessage(text); setError(isError); };
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); notify('Copied to clipboard.'); }
    catch { notify('Clipboard is not available. Use Download to save the content.', true); }
  }
  async function importEvidence(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      if (file.size > 1024 * 1024) throw new Error('Evidence imports are limited to 1 MB.');
      const incoming = parseImport(await file.text());
      const merged = mergeRuns(runs, incoming);
      if (!host) localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      setRuns(merged); setCandidateId(incoming[incoming.length - 1].id); setPage('review');
      notify(`Imported ${incoming.length} run${incoming.length === 1 ? '' : 's'}. ${host ? 'Loaded for this session; save a packet to share it.' : 'Saved in this browser only.'}`);
    } catch (e) { notify(e instanceof Error ? e.message : 'Import failed. No evidence was changed.', true); }
    finally { setImporting(false); }
  }
  function scenario(id: string) {
    setCandidateId(id); setPage('review'); setExpanded(id === 'fieldvision-mixed-split' ? 'samples' : null);
  }
  function loadExperiment() {
    try {
      const incoming = parseImport(JSON.stringify(IRIS_MANIFESTS));
      const merged = mergeRuns(runs, incoming);
      if (!host) localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      setRuns(merged); setBaselineId(incoming[0].id); setCandidateId(incoming[1].id);
      setPage('review'); setExpanded(null);
      notify('Loaded the real UCI Iris experiment: 16 trained models, 720 saved predictions. See Methods & trust for the scope and reproduction recipe.');
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not load the experiment.', true); }
  }

  function loadPacket(packet: DecisionPacket) {
    const merged = mergeRuns(runsRef.current, [packet.baseline, packet.candidate]);
    setRuns(merged); setBaselineId(packet.baseline.id); setCandidateId(packet.candidate.id);
    setPolicy(packet.review.policy); setPage('packet');
    if (packet.issueKey) setLoadedPacketContext({ fingerprint: packet.fingerprint, issueKey: packet.issueKey });
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#" onClick={e => { e.preventDefault(); setPage('review'); }}><span className="brand-icon"><Layers3 size={21} /></span><span>tracebench<span className="brand-period">.</span></span></a>
      <div className="workspace-label">WORKSPACE</div>
      <div className="workspace-name"><div className="workspace-avatar">R</div><div><strong>Research & development</strong><span>{host ? `Jira issue ${host.issue.key}` : 'Local evidence workspace'}</span></div></div>
      <div className="nav-caption">EVIDENCE OPERATIONS</div>
      <nav aria-label="Main navigation">
        {([
          ['review', ClipboardCheck, 'Review desk'], ['library', Database, 'Evidence library'], ['packet', FileCheck2, 'Decision packet'], ['methods', BookOpen, 'Methods & trust'],
        ] as const).map(([key, Icon, label]) => <button key={key} className={`nav-item ${page === key ? 'active' : ''}`} onClick={() => setPage(key)} aria-current={page === key ? 'page' : undefined}><Icon size={18} />{label}{key === 'library' && <span className="nav-count">{runs.length}</span>}</button>)}
      </nav>
      <div className="nav-caption queue-caption">EXAMPLE REVIEW QUEUE</div>
      <div className="queue-links">{DEMO_ISSUES.map((item, i) => <button key={item.key} onClick={() => scenario(item.runId)} className={candidateId === item.runId ? 'selected' : ''}><span className={`small-dot dot-${i}`} /><span>{item.key}</span><span>{i === 0 ? 'First pass' : i === 1 ? 'Matched rerun' : 'Seed coverage'}</span></button>)}</div>
      <div className="sidebar-bottom"><div className="privacy-card"><ShieldCheck size={18} /><strong>{host ? 'Save evidence deliberately' : 'Your evidence stays here'}</strong><p>{host ? 'Imports stay in this session until you save a packet to Atlassian storage for this issue.' : 'Local mode stores imports in this browser. No model API or external upload.'}</p></div><button className="nav-item" onClick={() => host ? setPage("packet") : setShowSetup(true)}><Link2 size={17} />{host ? "Shared evidence" : "Connect to Jira"}<ArrowUpRight size={14} className="push-right" /></button><div className="profile"><div className="profile-avatar">TB</div><div><strong>TraceBench preview</strong><span>Codegeist 2026 candidate</span></div><span className="preview-dot" /></div></div>
    </aside>

    <div className="main-shell">
      <header className="topbar"><div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>{({ review: 'Review desk', library: 'Evidence library', packet: 'Decision packet', methods: 'Methods & trust' })[page]}</strong></div><div className="topbar-right"><span className="local-pill"><span />{host ? host.issue.key : 'Local preview'}</span><button className="icon-button" aria-label="View methods and limitations" onClick={() => setPage('methods')}><CircleHelp size={19} /></button><span className="top-avatar">R</span></div></header>
      <main>
        {host && <div className="cloud-context-note">Reviewing evidence for <strong>{host.issue.key}</strong>. Imports are temporary until saved. Use <button className="text-button" onClick={() => setPage("packet")}>Decision packet</button> to save or retrieve shared evidence.</div>}
        <div className="demo-banner"><Beaker size={16} /><span>{base.provenance === 'synthetic' || candidate.provenance === 'synthetic' ? <><strong>Example workspace.</strong> {host ? 'Selected model results are synthetic demonstration data.' : 'Selected model results and Jira context are synthetic.'} Import your own manifests for a real evidence review.</> : <><strong>Supplied experiment evidence.</strong> Metrics come from imported records. Review source artifacts and experimental design before accepting the claim.</>}</span><button onClick={() => fileInput.current?.click()}>Import evidence <ArrowRight size={14} /></button></div>
        <input ref={fileInput} name="evidence-file" type="file" accept=".json,application/json" className="visually-hidden" aria-label="Import evidence JSON" onChange={importEvidence} />

        {page === 'review' && <>
          <div className="page-heading"><div><div className="eyebrow"><span /> EVIDENCE BEFORE CONFIDENCE</div><h1>Turn results into decisions.</h1><p>A better number is a start. A defensible comparison is the next step.</p></div><button className="button primary" onClick={() => fileInput.current?.click()} disabled={importing}>{importing ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}Import run</button></div>
          <div className="stat-grid">
            <Stat label="RUNS IN WORKSPACE" value={String(runs.length).padStart(2, '0')} caption="Versioned evidence records" icon={<Database size={18} />} />
            <Stat label="CURRENT COMPARISON" value={`${passedCount}/${review.checks.length}`} caption="Review checks passed" icon={<ListChecks size={18} />} accent="blue" />
            <Stat label="PAIRED REPLICATES" value={review.statistics ? String(review.statistics.n).padStart(2, '0') : '—'} caption={review.statistics ? 'Independent repeats declared' : 'Withheld until checks pass'} icon={<Activity size={18} />} />
            <Stat label="OPEN REVIEW ITEMS" value={String(openChecks.length).padStart(2, '0')} caption={blockedChecks.length ? `${blockedChecks.length} comparability blocker${blockedChecks.length === 1 ? '' : 's'}` : 'Follow-ups before a decision'} icon={<FlagIcon />} accent={openChecks.length ? 'amber' : 'green'} />
          </div>

          <section className="comparison-card">
            <div className="section-heading"><div><span className="section-icon"><GitBranch size={17} /></span><h2>Compare evidence</h2><span className="subtle-tag">Controlled review</span></div><button className="text-button" onClick={() => setShowPolicy(true)}><SlidersHorizontal size={15} />Review policy</button></div>
            <div className="compare-selectors"><RunSelector label="BASELINE" value={base.id} runs={runs} onChange={setBaselineId} /><div className="versus"><ArrowRight size={19} /></div><RunSelector label="CANDIDATE" value={candidate.id} runs={runs} onChange={id => { setCandidateId(id); setExpanded(null); }} /></div>
            <div className={`verdict ${review.state}`}><div className="verdict-icon">{review.state === 'blocked' ? <ShieldCheck size={25} /> : review.state === 'ready' ? <CheckCircle2 size={25} /> : <TriangleAlert size={25} />}</div><div><div className="verdict-label">{review.state === 'blocked' ? 'COMPARABILITY GATE' : 'REVIEW OUTCOME'}</div><h3>{review.headline}</h3><p>{blockedChecks[0]?.detail || (review.state === 'ready' ? 'Matched conditions, repeat coverage, and the practical gain threshold all pass. A human review is still required.' : openChecks[0]?.detail)}</p></div><Badge state={review.state} /></div>
            <div className="comparison-bottom"><div><Fingerprint size={14} /><span>Decision <code>{review.fingerprint.slice(0, 12)}</code></span></div><button className="text-button" onClick={() => setPage('packet')}>Open decision packet<ArrowRight size={15} /></button></div>
          </section>

          <div className="review-columns"><section className="card audit-card"><div className="card-heading"><div><h2>Evidence checks</h2><p>Inspect the assumptions behind the comparison.</p></div><span className="completion">{passedCount} passed</span></div><div className="audit-list">{review.checks.map(check => <div key={check.id} className={`audit-item ${expanded === check.id ? 'expanded' : ''}`}><button className="audit-row" onClick={() => setExpanded(expanded === check.id ? null : check.id)} aria-expanded={expanded === check.id}><IconStatus level={check.level} /><span>{check.title}</span><span className={`check-label ${check.level}`}>{check.level === 'pass' ? 'Passed' : check.level === 'block' ? 'Blocked' : 'Review'}</span><ChevronDown size={14} /></button>{expanded === check.id && <div className="audit-detail"><p>{check.detail}</p>{check.action && <div><ArrowRight size={14} /><span>{check.action}</span></div>}{check.id === 'samples' && <div className="hash-compare"><div><span>Baseline digest</span><code>{base.dataset.sampleOrderHash.slice(0, 24)}…</code></div><div><span>Candidate digest</span><code>{candidate.dataset.sampleOrderHash.slice(0, 24)}…</code></div></div>}</div>}</div>)}</div></section>
            <div className="right-column"><section className="card metric-card"><div className="card-heading"><div><h2>Performance evidence</h2><p>{base.evaluation.metric} · {base.evaluation.direction} is better</p></div><Activity size={18} /></div><div className="metric-pair"><div><span>BASELINE MEAN</span><strong>{formatValue(review.baselineMean)}</strong></div><ArrowRight size={18} /><div><span>CANDIDATE MEAN</span><strong>{formatValue(review.candidateMean)}</strong></div></div>{review.statistics ? <><div className="gain-number">{review.statistics.gain > 0 ? '+' : ''}{formatValue(review.statistics.gain)}<span>absolute gain</span></div><ConfidencePlot review={review} /><p className="chart-note">95% paired seed-bootstrap interval. Variability across seeds, not across dataset samples.</p></> : <div className="withheld-chart"><div className="muted-bars"><span /><span /><span /><span /><span /><span /><span /><span /></div><span className="withheld-label"><ShieldCheck size={14} />Comparative gain withheld</span><p>Individual means are visible. An improvement claim needs comparable evidence.</p></div>}</section>
            <section className="card brief-card"><div className="brief-title"><span><Sparkles size={17} /></span><h2>Reviewer brief</h2><span className="rules-label">Rule-based</span></div><p>{review.state === 'blocked' ? 'Do not carry the headline gain into a release decision yet. Resolve the comparability checks, then evaluate the claim again.' : review.state === 'ready' ? 'The declared evidence clears this policy. Review the source artifacts and experimental design before accepting the result.' : 'The records can be inspected, but the claim needs stronger support. Address the open items before sign-off.'}</p><div className="next-action"><span>NEXT ACTION</span><strong>{openChecks[0]?.action || 'Inspect source artifacts and obtain a human review.'}</strong></div>{candidate.id === 'fieldvision-mixed-split' && <button className="button secondary full" onClick={() => scenario('fieldvision-gated-fusion')}>Inspect the matched rerun<ArrowRight size={16} /></button>}{issueKey && <div className="issue-reference"><span className="jira-diamond" /><code>{issueKey}</code><span>{host ? "Current Jira issue" : "Illustrative Jira context"}</span></div>}</section></div>
          </div>
        </>}

        {page === 'library' && <>
          <div className="page-heading"><div><div className="eyebrow">TRACEABLE INPUTS</div><h1>Every result has a record.</h1><p>Inspect, import, and export run evidence. Existing records cannot be silently overwritten.</p></div><button className="button primary" onClick={() => fileInput.current?.click()}><Upload size={17} />Import JSON</button></div>
          <div className="library-toolbar"><label className="search-box"><Search size={17} /><input name="search-evidence" aria-label="Search evidence records" placeholder="Find a run, model, or dataset…" value={query} onChange={e => setQuery(e.target.value)} /></label><div className="button-group"><button className="button secondary" onClick={loadExperiment}><FlaskConical size={16} />Load real experiment</button><button className="button secondary" onClick={() => download('tracebench-manifest-examples.json', JSON.stringify(DEMO_RUNS, null, 2))}><ArrowDownToLine size={16} />Example manifests</button></div></div>
          <div className="card library-table-wrap"><table className="library-table"><thead><tr><th>RUN / MODEL</th><th>DATASET</th><th>REPEATS</th><th>ORIGIN</th><th>CONTENT DIGEST</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>{runs.filter(r => `${r.name} ${r.model} ${r.dataset.name}`.toLowerCase().includes(query.toLowerCase())).map(run => <tr key={run.id}><td><button className="run-name" onClick={() => setDetailRun(run)}><span className="run-icon"><FlaskConical size={17} /></span><span><strong>{run.name}</strong><small>{run.model}</small></span></button></td><td>{run.dataset.name}<small>{run.dataset.version} · {run.dataset.split}</small></td><td>{run.replicates.length} seeds</td><td><span className="origin-tag">{run.provenance === 'synthetic' ? 'Synthetic' : 'User supplied'}</span></td><td><code>{contentHash(run).slice(0, 10)}</code></td><td><button className="icon-button" aria-label={`Inspect ${run.name}`} onClick={() => setDetailRun(run)}><ArrowUpRight size={17} /></button></td></tr>)}</tbody></table>{!runs.some(r => `${r.name} ${r.model} ${r.dataset.name}`.toLowerCase().includes(query.toLowerCase())) && <div className="empty-state"><Search size={24} /><h3>No matching runs</h3><p>Try a different name or import a new evidence manifest.</p></div>}</div>
          <div className="import-guide"><FileJson2 size={25} /><div><h3>Bring evidence, not just a score.</h3><p>A run manifest includes dataset and sample-order digests, evaluator version, checkpoint selection, training budget, and per-seed results. Imports are validated before saving; original model and dataset files are not uploaded or independently checked.</p></div></div>
        </>}

        {page === 'packet' && <>
          <div className="page-heading"><div><div className="eyebrow">FROM EXPERIMENT TO HANDOFF</div><h1>A decision with its evidence.</h1><p>Share the assumptions, checks, and limitations alongside the result.</p></div><div className="button-group"><button className="button secondary" onClick={() => copy(markdown)}><Copy size={16} />Copy brief</button><button className="button primary" onClick={() => download(`tracebench-${candidate.id}.json`, JSON.stringify(makePacket(base, candidate, review, packetIssueKey), null, 2))}><ArrowDownToLine size={17} />Export packet</button></div></div>
          {host && <CloudEvidence host={host} baseline={base} candidate={candidate} policy={policy} fingerprint={review.fingerprint} onLoad={loadPacket} notify={notify} copy={copy} />}
          <div className="packet-layout"><section className="card packet-document"><div className="packet-document-head"><div className="mini-brand"><Layers3 size={20} />tracebench.</div><span>DECISION RECORD</span></div><div className="packet-title"><Badge state={review.state} /><h2>{candidate.name}</h2><p>{review.headline}</p></div><div className="packet-facts"><div><span>Baseline</span><strong>{base.name}</strong></div><div><span>Evidence</span><strong>{base.provenance === 'synthetic' ? 'Synthetic demonstration' : 'Author-supplied manifests'}</strong></div><div><span>Evaluation</span><strong>{base.dataset.name} / {base.dataset.split}</strong></div><div><span>Decision fingerprint</span><code>{review.fingerprint.slice(0, 20)}</code></div></div><h3>Findings</h3><div className="packet-findings">{review.checks.map(c => <div key={c.id}><IconStatus level={c.level} /><div><strong>{c.title}</strong><p>{c.detail}</p></div></div>)}</div><h3>Method & limits</h3><ul className="limitations">{makePacket(base, candidate, review).limitations.map(l => <li key={l}>{l}</li>)}</ul><div className="packet-footer"><Fingerprint size={15} /><span>Content-addressed review · tracebench-v1</span></div></section><aside className="packet-side"><section className="card"><h3>Ready for a human review</h3><p>JSON includes both full run manifests, review policy, computed findings, and source fingerprints.</p><button className="button secondary full" onClick={() => download(`tracebench-${candidate.id}.md`, markdown, 'text/markdown')}><ArrowDownToLine size={16} />Download Markdown</button><div className="divider" /><h4>Jira publishing</h4><p>{host ? "Use Save current packet to share evidence through this app. Jira comments and issue status remain unchanged." : "This preview does not post comments or change issues. Cloud publishing will require a registered Forge app and an authorized Jira installation."}</p><button className="text-button" onClick={() => host ? setPage("packet") : setShowSetup(true)}>See integration status<ArrowRight size={14} /></button></section></aside></div>
        </>}

        {page === 'methods' && <>
          <div className="page-heading"><div><div className="eyebrow">TRANSPARENT BY DESIGN</div><h1>Confidence has conditions.</h1><p>TraceBench is a review aid. Every conclusion is bounded by the evidence provided.</p></div></div>
          <div className="methods-grid"><Method icon={<GitBranch />} title="Compare like with like">Dataset version, split, sample count and order, task, evaluator, metric units, and replicate seeds must match. If a required check fails, the app withholds the comparative gain.</Method><Method icon={<Activity />} title="Quantify repeated-run variability">The app pairs records by seed and uses 5,000 deterministic bootstrap resamples of the signed differences. The percentile interval summarizes seed variability; it is not an interval over all possible datasets.</Method><Method icon={<Fingerprint />} title="Make decisions reproducible">SHA-256 digests identify the supplied manifests and decision policy. Exports include complete source records and assumptions, so the decision can be recomputed. A digest is not proof that a supplied artifact exists.</Method><Method icon={<ShieldCheck />} title="Respect evidence boundaries">Synthetic examples are explicitly marked. Uploaded metrics and artifact hashes remain author-supplied. Source data, training code, and checkpoint contents must be reviewed separately.</Method></div>
          <section className="card policy-explainer"><h2>Current review policy</h2><div className="policy-values"><div><span>Minimum paired seeds</span><strong>{policy.minReplicates}</strong></div><div><span>Minimum absolute gain</span><strong>{policy.minAbsoluteGain}</strong></div><div><span>Matched training budget</span><strong>{policy.requireMatchedBudget ? 'Required' : 'Not required'}</strong></div></div><p>The threshold is in the selected metric's units. Declare this policy before inspecting results. Changing it changes the decision fingerprint; it does not strengthen the underlying experiment.</p><button className="button secondary" onClick={() => setShowPolicy(true)}><Settings2 size={16} />Edit policy</button></section>
          <section className="card integration-roadmap"><div><FlaskConical size={24} /><h2>A small experiment you can reproduce</h2></div><p>We trained 16 softmax models on public UCI Iris data, using eight paired seeds and one frozen 105/45 train/test split. The baseline uses one input feature; the candidate uses all four. Saved model parameters reproduce all 720 predictions and their macro-F1 scores. This is an integration example, not a novel ML result. Matching update counts do not imply matching computation costs.</p><p>The standard-library Python recipe, ordered IDs, model files, predictions, and hash verifier are included under <code>benchmarks/iris</code>. Dataset: Fisher, R. (1936), UCI Iris, DOI 10.24432/C56C76, CC BY 4.0.</p><div className="button-group"><button className="button primary" onClick={loadExperiment}>Review the real experiment<ArrowRight size={16} /></button><button className="button secondary" onClick={() => download('tracebench-iris-real-manifests.json', JSON.stringify(IRIS_MANIFESTS, null, 2))}><ArrowDownToLine size={16} />Experiment manifests</button></div></section>
          <section className="card integration-roadmap"><div><Link2 size={24} /><h2>Built for the research-to-Jira handoff</h2></div><p>{host ? "Shared packets are stored only when you choose Save current packet. Issue access is checked again for every operation. A saved packet records the evidence and policy; human review remains required." : "The local engine and interface are functional. Forge SDK adapters and Bridge integration are prepared. Real registration, installation, Jira permissions and Rovo acceptance tests remain pending."}</p><div className="roadmap-steps"><span className="done"><Check size={15} /> Evidence engine</span><span className="done"><Check size={15} /> Local review desk</span><span><span className="empty-circle" /> Forge registration</span><span><span className="empty-circle" /> Jira & Rovo verification</span></div></section>
        </>}
        <footer className="page-footer"><span><ShieldCheck size={13} />Evidence first. Human judgment always.</span><span>{host ? "TraceBench · Jira evidence workspace" : "TraceBench · Local preview v0.1"}</span></footer>
      </main>
    </div>

    {message && <div className={`toast ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}>{error ? <TriangleAlert size={18} /> : <Info size={18} />}<span>{message}</span><button onClick={() => setMessage('')} aria-label="Dismiss notification"><X size={16} /></button></div>}
    {showPolicy && <Modal title="Review policy" onClose={() => setShowPolicy(false)}><p className="modal-intro">Set the acceptance conditions for this comparison. Policy changes are included in the decision fingerprint.</p><label className="field">Minimum independent replicate seeds<input name="minimum-replicates" type="number" min="3" max="200" value={policy.minReplicates} onChange={e => { const v = Number(e.target.value); if (Number.isInteger(v) && v >= 3 && v <= 200) setPolicy({ ...policy, minReplicates: v }); }} /></label><label className="field">Minimum absolute gain ({base.evaluation.unit})<input name="minimum-gain" type="number" min="0" max="1000000000000" step="0.001" value={policy.minAbsoluteGain} onChange={e => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= 0 && v <= 1e12) setPolicy({ ...policy, minAbsoluteGain: v }); }} /></label><label className="checkbox-field"><input name="matched-budget" type="checkbox" checked={policy.requireMatchedBudget} onChange={e => setPolicy({ ...policy, requireMatchedBudget: e.target.checked })} />Require matching training budget, data version, and precision</label><div className="modal-callout"><Info size={17} />Choose the policy before examining results. The bootstrap interval measures paired-seed variability only.</div><button className="button primary full" onClick={() => setShowPolicy(false)}>Apply to this review<Check size={16} /></button></Modal>}
    {showSetup && !host && <Modal title="Jira & Rovo integration" onClose={() => setShowSetup(false)}><span className="integration-pending">Not connected</span><p className="modal-intro">This build is the working local product. A Forge app must be registered and installed before it can read or publish Jira evidence.</p><ol className="setup-list"><li>Create or sign in to your Atlassian developer account.</li><li>Register the app with the official Forge CLI and accept the applicable terms yourself.</li><li>Provision the official Codegeist development site and install the app.</li><li>Verify authorized issue access, evidence storage, and Rovo actions end to end.</li></ol><a className="button secondary full" href="https://codegeist2026.devpost.com/resources" target="_blank" rel="noreferrer">Official setup resources<ArrowUpRight size={16} /></a><p className="fine-print">No credentials are requested or stored by this preview. No external API calls are made.</p></Modal>}
    {detailRun && <Modal title="Evidence record" onClose={() => setDetailRun(null)} wide><div className="record-title"><div><h3>{detailRun.name}</h3><p>{detailRun.id}</p></div><span className="origin-tag">{detailRun.provenance}</span></div><div className="digest-row"><Fingerprint size={16} /><code>{contentHash(detailRun)}</code><button className="icon-button" aria-label="Copy full content hash" onClick={() => copy(contentHash(detailRun))}><Copy size={15} /></button></div><pre className="json-preview">{JSON.stringify(detailRun, null, 2)}</pre><div className="button-group"><button className="button secondary" onClick={() => download(`${detailRun.id}.json`, JSON.stringify(detailRun, null, 2))}><ArrowDownToLine size={16} />Download record</button><button className="button primary" onClick={() => { setCandidateId(detailRun.id); setPage('review'); setDetailRun(null); }}>Review this run<ArrowRight size={16} /></button></div></Modal>}
  </div>;
}

function FlagIcon() { return <ClipboardCheck size={18} />; }
function Stat({ label, value, caption, icon, accent = '' }: { label: string; value: string; caption: string; icon: ReactNode; accent?: string }) { return <div className={`stat-card ${accent}`}><div className="stat-top"><span>{label}</span>{icon}</div><strong>{value}</strong><p>{caption}</p></div>; }
function RunSelector({ label, value, runs, onChange }: { label: string; value: string; runs: Run[]; onChange: (id: string) => void }) { const run = runs.find(r => r.id === value)!; return <label className="run-selector"><span>{label}</span><div><FlaskConical size={18} /><select name={label.toLowerCase()} aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{runs.map(r => <option value={r.id} key={r.id}>{r.name}</option>)}</select><ChevronDown size={15} /></div><small>{run.model} <span>·</span> {run.replicates.length} seeds</small></label>; }
function Method({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) { return <section className="card method-card"><span className="method-icon">{icon}</span><h2>{title}</h2><p>{children}</p></section>; }
function ConfidencePlot({ review }: { review: Comparison }) {
  const s = review.statistics!;
  const vals = s.deltas.map(d => d.gain);
  const lo = Math.min(0, ...vals, s.interval[0], review.policy.minAbsoluteGain), hi = Math.max(...vals, s.interval[1], review.policy.minAbsoluteGain);
  const span = Math.max(hi - lo, 0.001), min = lo - span * 0.1, max = hi + span * 0.1;
  const x = (v: number) => 20 + (v - min) / (max - min) * 300;
  return <svg className="confidence-chart" viewBox="0 0 340 124" role="img" aria-label={`95 percent seed bootstrap interval from ${formatValue(s.interval[0])} to ${formatValue(s.interval[1])}. Mean gain ${formatValue(s.gain)}.`}><line x1="20" y1="86" x2="320" y2="86" stroke="#dce2e9" /><line x1={x(0)} y1="16" x2={x(0)} y2="89" stroke="#c5cdd9" strokeDasharray="3 4" /><line x1={x(review.policy.minAbsoluteGain)} y1="12" x2={x(review.policy.minAbsoluteGain)} y2="89" stroke="#a6b3cc" strokeDasharray="3 4" /><text x={x(review.policy.minAbsoluteGain)} y="106" textAnchor="middle" fontSize="9" fill="#64748b">policy {formatValue(review.policy.minAbsoluteGain, 3)}</text><rect x={x(s.interval[0])} y="29" width={Math.max(2, x(s.interval[1]) - x(s.interval[0]))} height="24" rx="6" fill="#dce8ff" /><line x1={x(s.interval[0])} y1="41" x2={x(s.interval[1])} y2="41" stroke="#3a6fd8" strokeWidth="3" /><circle cx={x(s.gain)} cy="41" r="5" fill="#315fbc" stroke="white" strokeWidth="2" />{s.deltas.map((d, i) => <circle key={d.seed} cx={x(d.gain)} cy={70 + (i % 2) * 6} r="3" fill="#9cacbd"><title>Seed {d.seed}: {formatValue(d.gain)}</title></circle>)}<text x="20" y="121" fontSize="9" fill="#7e8b9c">Less gain</text><text x="320" y="121" fontSize="9" textAnchor="end" fill="#7e8b9c">More gain →</text></svg>;
}
function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  return <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section ref={dialog} className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onKeyDown={e => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key !== 'Tab') return;
      const controls = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]')].filter(x => x.offsetParent !== null);
      const first = controls[0], last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    }}><header><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button></header>{children}</section>
  </div>;
}
