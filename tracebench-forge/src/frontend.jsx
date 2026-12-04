import React, { useEffect, useMemo, useRef, useState } from 'react';
import ForgeReconciler, {
  Button, ButtonGroup, Code, CodeBlock, DynamicTable, Heading, Inline, Label,
  Lozenge, SectionMessage, Select, Spinner, Stack, Text, TextArea, Textfield,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';
import {
  compareRuns, connectJira, DEFAULT_POLICY, DEMO_RUNS, formatValue,
  makeMarkdown, makePacket, parseImport,
} from './generated/review';
import irisRuns from './generated/iris.json';

const stateLabel = { ready: 'Meets review policy', blocked: 'Comparison blocked', 'needs-evidence': 'More evidence needed' };
const appearance = { ready: 'success', blocked: 'error', 'needs-evidence': 'warning' };

// UI Kit runs in the browser. The Bridge supplies routing context, while the
// resolver independently authenticates the user and checks Jira access.
export function App() {
  // Forge's native reconciler can render between state updates. Keep the run
  // collection, selected IDs and policy together so a selection always refers
  // to an existing run, including imports and loading a different cloud packet.
  const [workspace, setWorkspace] = useState({
    runs: DEMO_RUNS, baseId: DEMO_RUNS[0].id, candidateId: DEMO_RUNS[1].id,
    policy: DEFAULT_POLICY, loadedPacket: null,
  });
  const { runs, baseId, candidateId, policy, loadedPacket } = workspace;
  const [session, setSession] = useState(null);
  const [connecting, setConnecting] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState('');
  const [fingerprint, setFingerprint] = useState('');
  const [importText, setImportText] = useState('');
  const [exportKind, setExportKind] = useState('');
  const [policyText, setPolicyText] = useState(JSON.stringify(DEFAULT_POLICY, null, 2));
  const busyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    connectJira({ getContext: () => view.getContext(), invoke }).then(value => {
      if (!cancelled) setSession(value);
    }).catch(() => {
      if (!cancelled) setError('Jira context is unavailable. Open TraceBench from a Jira work item.');
    }).finally(() => { if (!cancelled) setConnecting(false); });
    return () => { cancelled = true; };
  }, []);

  const base = runs.find(run => run.id === baseId);
  const candidate = runs.find(run => run.id === candidateId);
  const review = useMemo(() => compareRuns(base, candidate, policy), [base, candidate, policy]);
  const packet = loadedPacket || makePacket(base, candidate, review, session?.issue.key);
  const options = runs.map(run => ({ label: run.name, value: run.id }));
  const resetResult = () => { setReceipt(''); setError(''); setWorkspace(current => ({ ...current, loadedPacket: null })); setExportKind(''); };

  function chooseScenario(kind) {
    resetResult();
    const next = kind === 'iris' ? irisRuns : DEMO_RUNS;
    setWorkspace({ runs: next, baseId: next[0].id,
      candidateId: kind === 'matched' ? next[2].id : next[1].id,
      policy: DEFAULT_POLICY, loadedPacket: null });
    setPolicyText(JSON.stringify(DEFAULT_POLICY, null, 2));
    setFingerprint('');
  }

  function importEvidence() {
    try {
      const next = parseImport(importText);
      if (next.length < 2) throw new Error('Import at least two run manifests for a comparison.');
      resetResult();
      setWorkspace(current => ({ ...current, runs: next, baseId: next[0].id, candidateId: next[1].id, loadedPacket: null }));
      setImportText('');
    } catch (failure) { setError(failure.message || 'Could not import these manifests.'); }
  }

  // Timeouts never claim a write failed. A delayed write may still complete;
  // the displayed fingerprint allows an explicit read before any retry.
  async function withTimeout(operation) {
    let timer;
    try {
      return await Promise.race([
        operation,
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Cloud response timed out.')), 25000); }),
      ]);
    } finally { clearTimeout(timer); }
  }

  async function cloudOperation(kind) {
    if (!session || busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(''); setReceipt('');
    const expected = kind === 'save' ? review.fingerprint : fingerprint.trim();
    if (kind === 'save') setFingerprint(expected);
    try {
      if (kind === 'save') {
        const result = await withTimeout(session.save(base, candidate, policy));
        setReceipt(result.created ? 'Saved to this Jira work item.' : 'This exact packet was already saved; existing evidence was preserved.');
      } else {
        const saved = await withTimeout(session.read(expected));
        setWorkspace({ runs: [saved.baseline, saved.candidate], baseId: saved.baseline.id,
          candidateId: saved.candidate.id, policy: saved.review.policy, loadedPacket: saved });
        setPolicyText(JSON.stringify(saved.review.policy, null, 2)); setExportKind('');
        setReceipt('Loaded from Forge storage. The full packet was recomputed and its integrity verified.');
      }
    } catch (failure) {
      const message = failure.message || 'Cloud operation did not complete.';
      setError(kind === 'save' ? `Save is unconfirmed. ${message} Read the displayed fingerprint before retrying.` : message);
    } finally { busyRef.current = false; setBusy(false); }
  }

  const stats = review.statistics;
  const checkRows = review.checks.map(check => ({
    key: check.id,
    cells: [
      { key: check.level, content: <Lozenge appearance={check.level === 'pass' ? 'success' : check.level === 'block' ? 'removed' : 'moved'}>{check.level.toUpperCase()}</Lozenge> },
      { key: check.title, content: check.title },
      { key: check.id, content: <Text>{check.detail}{check.action ? ` Next: ${check.action}` : ''}</Text> },
    ],
  }));

  return (
    <Stack space="space.200">
      <Inline space="space.150" alignBlock="center">
        <Heading size="medium">TraceBench</Heading>
        <Lozenge>{session ? session.issue.key : 'Connecting to Jira'}</Lozenge>
      </Inline>
      <Text>Turn an experiment claim into reviewable evidence. Compare conditions, inspect uncertainty, and preserve the exact result on this work item.</Text>
      {connecting && <Spinner label="Connecting to Jira" />}
      {error && <SectionMessage appearance="error" title="Action needs attention"><Text>{error}</Text></SectionMessage>}

      <Heading size="small">Try an evidence review</Heading>
      <ButtonGroup>
        <Button isDisabled={busy} onClick={() => chooseScenario('drift')}>1. Hidden sample drift</Button>
        <Button isDisabled={busy} onClick={() => chooseScenario('matched')}>2. Matched rerun</Button>
        <Button isDisabled={busy} onClick={() => chooseScenario('iris')}>3. Reproducible Iris run</Button>
      </ButtonGroup>
      <Text>{base.provenance === 'synthetic' ? 'Synthetic demonstration: these example metrics do not establish a real model improvement.' : 'Author-supplied evidence: manifests describe the experiment, but the app cannot independently inspect the original artifacts.'}</Text>
      <Label labelFor="baseline">Baseline</Label>
      <Select inputId="baseline" options={options} value={options.find(option => option.value === baseId)} isDisabled={busy} onChange={option => { if (option) { resetResult(); setWorkspace(current => ({ ...current, baseId: option.value, loadedPacket: null })); } }} />
      <Label labelFor="candidate">Candidate</Label>
      <Select inputId="candidate" options={options} value={options.find(option => option.value === candidateId)} isDisabled={busy} onChange={option => { if (option) { resetResult(); setWorkspace(current => ({ ...current, candidateId: option.value, loadedPacket: null })); } }} />

      <SectionMessage appearance={appearance[review.state]} title={stateLabel[review.state]}>
        <Text>{review.headline}</Text>
        <Text>Run means: {formatValue(review.baselineMean)} → {formatValue(review.candidateMean)} {base.evaluation.unit} ({base.evaluation.metric}).</Text>
        <Text>{stats ? `Paired gain ${formatValue(stats.gain)}; 95% seed-bootstrap interval [${stats.interval.map(value => formatValue(value)).join(', ')}]; ${stats.n} paired seeds.` : 'No comparative gain is reported because comparability or replicate coverage is insufficient.'}</Text>
      </SectionMessage>
      <DynamicTable caption="Evidence checks" head={{ cells: [{ key: 'status', content: 'Status', width: 12 }, { key: 'check', content: 'Check', width: 25 }, { key: 'detail', content: 'Evidence and next action' }] }} rows={checkRows} />

      <Heading size="small">Preserve and retrieve evidence</Heading>
      <Text>Decision fingerprint</Text>
      <Code>{review.fingerprint}</Code>
      <Button appearance="primary" isDisabled={!session || busy} onClick={() => cloudOperation('save')}>{busy ? 'Cloud operation in progress…' : 'Save evidence to this issue'}</Button>
      <Text>Saving records the review state, including blocked comparisons. It does not approve a model or change the Jira workflow.</Text>
      <Label labelFor="fingerprint">Load a saved fingerprint</Label>
      <Textfield id="fingerprint" value={fingerprint} isDisabled={busy} onChange={event => setFingerprint(event.target.value)} placeholder="64-character SHA-256 fingerprint" />
      <Button isDisabled={!session || busy || !/^[a-f0-9]{64}$/.test(fingerprint.trim())} onClick={() => cloudOperation('read')}>Load and verify packet</Button>
      {/* Keep the cloud receipt beside the controls that produced it. This
          remains visible after saving or loading in a long evidence panel. */}
      {receipt && <SectionMessage appearance="success" title="Cloud receipt"><Text>{receipt}</Text></SectionMessage>}
      {session && <Text>In Rovo, choose the TraceBench agent and ask: Explain evidence for {session.issue.key}, fingerprint {review.fingerprint}.</Text>}

      <Heading size="small">Bring your experiment</Heading>
      <Label labelFor="manifest-json">Paste a JSON array with two or more run manifests</Label>
      <TextArea id="manifest-json" value={importText} onChange={event => setImportText(event.target.value)} isDisabled={busy} minimumRows={4} maxLength={1048576} isMonospaced />
      <Button isDisabled={busy || !importText.trim()} onClick={importEvidence}>Validate and import manifests</Button>
      <Label labelFor="policy-json">Review policy</Label>
      <TextArea id="policy-json" value={policyText} onChange={event => setPolicyText(event.target.value)} isDisabled={busy} minimumRows={3} isMonospaced />
      <Button isDisabled={busy} onClick={() => {
        try {
          const next = JSON.parse(policyText);
          compareRuns(base, candidate, next);
          resetResult(); setWorkspace(current => ({ ...current, policy: next, loadedPacket: null }));
        } catch { setError('Policy must contain minReplicates (3–200), minAbsoluteGain (nonnegative), and requireMatchedBudget (boolean).'); }
      }}>Apply policy</Button>

      <Heading size="small">Review packet</Heading>
      <ButtonGroup>
        <Button onClick={() => setExportKind(exportKind === 'json' ? '' : 'json')}>Show packet JSON</Button>
        <Button onClick={() => setExportKind(exportKind === 'markdown' ? '' : 'markdown')}>Show review Markdown</Button>
        <Button onClick={() => setExportKind(exportKind === 'manifests' ? '' : 'manifests')}>Show input manifests</Button>
      </ButtonGroup>
      {exportKind && <CodeBlock language={exportKind === 'markdown' ? 'text' : 'json'} text={exportKind === 'markdown' ? makeMarkdown(base, candidate, review, packet.issueKey) : JSON.stringify(exportKind === 'manifests' ? [base, candidate] : packet, null, 2)} />}
      <SectionMessage title="Method and limits">
        {packet.limitations.map((limit, index) => <Text key={index}>{limit}</Text>)}
      </SectionMessage>
    </Stack>
  );
}

ForgeReconciler.render(<App />);
