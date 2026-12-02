import { useState } from 'react';
import { ArrowDownToLine, Copy, LoaderCircle, ShieldCheck, Upload } from 'lucide-react';
import type { Policy, Run } from '../core/evidence';
import type { DecisionPacket, JiraSession } from './client';

export default function CloudEvidence({ host, baseline, candidate, policy, fingerprint, onLoad, notify, copy }: {
  host: JiraSession; baseline: Run; candidate: Run; policy: Policy; fingerprint: string;
  onLoad(packet: DecisionPacket): void; notify(message: string, error?: boolean): void; copy(text: string): void;
}) {
  const [busy, setBusy] = useState(false);
  const [lookup, setLookup] = useState('');
  const [saved, setSaved] = useState('');
  async function save() {
    setBusy(true);
    try {
      const result = await host.save(baseline, candidate, policy);
      setSaved(result.fingerprint); setLookup(result.fingerprint);
      notify(result.created ? `Saved immutable evidence for ${host.issue.key}. Keep its fingerprint for later review.` : 'This exact evidence packet is already saved. Its contents were not replaced.');
    } catch (e) { notify(e instanceof Error ? e.message : 'The save could not be confirmed.', true); }
    finally { setBusy(false); }
  }
  async function read() {
    setBusy(true);
    try { const packet = await host.read(lookup.trim()); onLoad(packet); notify(`Loaded verified packet ${packet.fingerprint.slice(0, 12)} from this issue.`); }
    catch (e) { notify(e instanceof Error ? e.message : 'The packet could not be read.', true); }
    finally { setBusy(false); }
  }
  return <section className="card cloud-evidence" aria-labelledby="cloud-title">
    <div className="cloud-heading"><ShieldCheck size={21} /><div><h2 id="cloud-title">Evidence for {host.issue.key}</h2><p>Save both manifests, review policy and findings in this app's Atlassian storage. People with access to this issue can retrieve the packet. A saved packet does not approve the experiment.</p></div></div>
    <div className="button-group"><button className="button primary" disabled={busy} onClick={save}>{busy ? <LoaderCircle className="spin" size={16} /> : <Upload size={16} />}Save current packet</button><button className="button secondary" onClick={() => copy(fingerprint)}><Copy size={16} />Copy fingerprint</button>{saved === fingerprint && <span className="badge ready">Saved to this issue</span>}</div>
    <form className="cloud-lookup" onSubmit={e => { e.preventDefault(); if (!busy) void read(); }}><label htmlFor="packet-fingerprint">Retrieve a saved packet by its full fingerprint</label><div><input id="packet-fingerprint" name="packet-fingerprint" value={lookup} onChange={e => setLookup(e.target.value)} placeholder="64-character SHA-256 fingerprint" pattern="[a-f0-9]{64}" maxLength={64} required autoComplete="off" spellCheck={false} /><button className="button secondary" disabled={busy} type="submit"><ArrowDownToLine size={16} />Load packet</button></div></form>
    <p className="fine-print">Access is checked again for every save and read. Saving requires permission to edit this issue. No Jira comment or status change is made. Synthetic examples retain their demonstration label.</p>
  </section>;
}
