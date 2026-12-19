/**
 * «الإعلانات» (inside a mosque profile): text or picture announcements shown nearly full screen
 * at one or more times a day, for a set length. Each mosque has its own; its supervisor manages them.
 */
import { useState } from 'react';
import type { Announcement, AnnSlot, PrayerKey } from '../../domain/types';
import { slotsOf } from '../../core/announcements';
import { PRAYER_KEYS } from '../../domain/types';
import { WEEKDAYS_AR } from '../../core/time';
import { editConfig, useEditCfg, useEditReady } from './editTarget';
import { AnnouncementView } from '../display/AnnouncementOverlay';
import { Badge, Btn, Card, DateInput, Field, Grid, Note, TextInput, TimeInput, Toggle } from './kit';
import { IconEye, IconPlus, IconTrash } from '../common/icons';

const ANCHORS: ['beforeAdhan' | 'afterAdhan' | 'beforeIqamah' | 'afterAdhkar', string][] = [
  ['beforeAdhan', 'قبل الأذان'], ['afterAdhan', 'بعد الأذان'], ['beforeIqamah', 'قبل الإقامة'], ['afterAdhkar', 'بعد الأذكار'],
];
const PRAYER_AR: Record<PrayerKey, string> = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };

const newAnn = (): Announcement => ({ id: `an-${Date.now().toString(36)}`, enabled: true, kind: 'text', title: '', text: '', image: '', times: ['20:00'], days: 'all', fromDate: '', toDate: '', durationMin: 2 });

/** Resizes a picture (max 1600 px) to a JPEG data URL small enough to sync to the mosque's screens. */
async function imageToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('تعذّر قراءة الصورة')); i.src = url; });
    let w = img.naturalWidth, h = img.naturalHeight;
    const k = Math.min(1, 1600 / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    for (const q of [0.85, 0.75, 0.62, 0.5]) { const d = c.toDataURL('image/jpeg', q); if (d.length < 650_000 || q === 0.5) return d; }
    return c.toDataURL('image/jpeg', 0.5);
  } finally { URL.revokeObjectURL(url); }
}

export function AnnouncementsSection() {
  const cfg = useEditCfg();
  const ready = useEditReady();
  const [preview, setPreview] = useState<Announcement | null>(null);
  const [err, setErr] = useState('');
  if (!ready) return null;
  const list = cfg.announcements ?? [];
  const setList = (fn: (l: Announcement[]) => Announcement[]) => editConfig((c) => { c.announcements = fn([...(c.announcements ?? [])]); });
  const setSlots = (a0: Announcement, fn: (ss: AnnSlot[]) => void) => setA(a0.id, (b) => { const ss = slotsOf(b).map((x) => ({ ...x })); fn(ss); b.slots = ss; });
  const setA = (id: string, fn: (a: Announcement) => void) => setList((l) => l.map((a) => { if (a.id !== id) return a; const b = { ...a, times: [...a.times], days: Array.isArray(a.days) ? [...a.days] : a.days }; fn(b); return b; }));

  return (
    <div className="flex flex-col gap-4" data-testid="announcements">
      {preview && (
        <div className="fixed inset-0 z-[200] bg-[#062A22]" onClick={() => setPreview(null)}>
          <AnnouncementView a={preview} />
          <button onClick={() => setPreview(null)} className="fixed left-4 top-4 z-[210] h-10 rounded-xl bg-white/90 px-4 text-[14px] font-bold text-ink">إغلاق المعاينة</button>
        </div>
      )}
      <Card title="الإعلانات" actions={<Btn small kind="primary" onClick={() => setList((l) => [...l, newAnn()])}><IconPlus size={15} />إعلان جديد</Btn>}>
        <Note>يظهر الإعلان بملء الشاشة تقريباً (تبقى الشاشة الرئيسية ظاهرة بشكل ضبابي حوله) في الأوقات التي تحددها، للمدة التي تختارها. لا يظهر أثناء الأذان والعد التنازلي للإقامة والشاشة السوداء والأذكار. الإعلانات خاصة بهذا المسجد.</Note>
        {err && <div className="mt-2"><Note tone="error">{err}</Note></div>}
        {!list.length && <p className="m-0 mt-3 text-[13px] text-muted">لا توجد إعلانات بعد.</p>}
      </Card>
      {list.map((a, i) => (
        <Card key={a.id} title={`إعلان ${i + 1}${a.title ? ` — ${a.title}` : ''}`}
          actions={<span className="flex flex-wrap gap-1.5">{a.enabled ? <Badge tone="teal">مفعّل</Badge> : <Badge tone="muted">متوقف</Badge>}
            <Btn small onClick={() => setPreview(a)}><IconEye size={14} />معاينة</Btn>
            <Btn small kind="danger" onClick={() => setList((l) => l.filter((x) => x.id !== a.id))}><IconTrash size={14} />حذف</Btn></span>}>
          <div className="flex flex-col gap-3" data-testid={`ann-${i}`}>
            <Toggle checked={a.enabled} onChange={(v) => setA(a.id, (b) => { b.enabled = v; })} label="عرض هذا الإعلان" />
            <div className="flex gap-1 self-start rounded-xl border border-line p-1">
              {(['text', 'image'] as const).map((k) => (
                <button key={k} onClick={() => setA(a.id, (b) => { b.kind = k; })} className={`h-8 rounded-lg px-3 text-[13px] font-bold ${a.kind === k ? 'bg-teal text-white' : 'text-ink2'}`}>{k === 'text' ? 'نص مكتوب' : 'صورة'}</button>
              ))}
            </div>
            <Field label="العنوان (اختياري)"><TextInput value={a.title} onCommit={(v) => setA(a.id, (b) => { b.title = v; })} placeholder="مثال: محاضرة الجمعة" maxLength={80} /></Field>
            {a.kind === 'text' ? (
              <Field label="نص الإعلان">
                <textarea className="min-h-[110px] w-full rounded-xl border border-line px-3 py-2 text-[15px] leading-7 outline-none focus:border-teal" defaultValue={a.text} maxLength={600}
                  onBlur={(e) => { const v = e.target.value; if (v !== a.text) setA(a.id, (b) => { b.text = v; }); }} placeholder="اكتب نص الإعلان" data-testid={`ann-text-${i}`} />
              </Field>
            ) : (
              <Field label="الصورة" hint="تُصغَّر تلقائياً لتصل إلى شاشات المسجد بسرعة.">
                <div className="flex flex-wrap items-center gap-3">
                  {a.image && <img src={a.image} alt="" className="h-24 w-40 rounded-lg border border-line bg-black object-contain" />}
                  <label className="inline-flex h-10 cursor-pointer items-center rounded-xl border border-line bg-white px-3 text-[13px] font-bold text-ink2 hover:border-teal">
                    {a.image ? 'تغيير الصورة' : 'رفع صورة'}
                    <input type="file" accept="image/*" className="hidden" data-testid={`ann-file-${i}`} onChange={async (e) => {
                      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
                      setErr('');
                      try { const d = await imageToDataUrl(f); setA(a.id, (b) => { b.image = d; }); } catch (x) { setErr((x as Error).message); }
                    }} />
                  </label>
                </div>
              </Field>
            )}
            <Field label="متى يظهر الإعلان">
              <div className="flex flex-wrap gap-1 self-start rounded-xl border border-line p-1">
                {(['times', 'prayer'] as const).map((m) => (
                  <button key={m} data-testid={`ann-mode-${m}-${i}`} onClick={() => setA(a.id, (b) => { b.mode = m; if (m === 'prayer') { b.slots = slotsOf(b); b.prayers = b.prayers ?? [...PRAYER_KEYS]; } })}
                    className={`h-8 rounded-lg px-3 text-[13px] font-bold ${(a.mode ?? 'times') === m ? 'bg-teal text-white' : 'text-ink2'}`}>{m === 'times' ? 'في أوقات محددة' : 'مع الصلوات (قبل/بعد الأذان أو الإقامة أو الأذكار)'}</button>
                ))}
              </div>
            </Field>
            {a.mode === 'prayer' ? (
              <div className="flex flex-col gap-3 rounded-xl border border-line bg-paper p-3">
                <Field label="مواعيد العرض" hint="يمكن إضافة أكثر من موعد، ولكل موعد مدته.">
                  <div className="flex flex-col gap-2">
                    {slotsOf(a).map((sl, k) => (
                      <div key={k} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-2" data-testid={`ann-slot-${i}-${k}`}>
                        <div className="flex flex-wrap gap-1">
                          {ANCHORS.map(([an, label]) => (
                            <button key={an} data-testid={`ann-anchor-${an}-${i}-${k}`} onClick={() => setSlots(a, (ss) => { ss[k] = { ...ss[k], anchor: an, offsetMin: an.startsWith('before') && !(ss[k].offsetMin > 0) ? 5 : ss[k].offsetMin }; })}
                              className={`h-8 rounded-lg border px-2.5 text-[12.5px] font-bold ${sl.anchor === an ? 'border-teal bg-teal text-white' : 'border-line bg-white text-ink2'}`}>{label}</button>
                          ))}
                        </div>
                        <label className="inline-flex items-center gap-1 text-[12.5px] text-ink2">{sl.anchor.startsWith('before') ? 'قبله بـ' : 'بعده بـ'}
                          <NumIn key={`o-${sl.anchor}-${sl.offsetMin}`} value={sl.offsetMin} min={0} testId={`ann-off-${i}-${k}`} onCommit={(v) => setSlots(a, (ss) => { ss[k] = { ...ss[k], offsetMin: v }; })} />د</label>
                        <label className="inline-flex items-center gap-1 text-[12.5px] text-ink2">لمدة
                          <NumIn key={`d-${sl.durationMin}`} value={sl.durationMin} min={0.1} testId={`ann-sdur-${i}-${k}`} onCommit={(v) => setSlots(a, (ss) => { ss[k] = { ...ss[k], durationMin: v }; })} />د</label>
                        {slotsOf(a).length > 1 && <button aria-label="حذف الموعد" onClick={() => setSlots(a, (ss) => { ss.splice(k, 1); })} className="mr-auto h-8 w-8 rounded-lg text-rose hover:bg-[#FDECEA]">×</button>}
                      </div>
                    ))}
                    <div data-testid={`ann-addslot-${i}`}><Btn small onClick={() => setSlots(a, (ss) => { ss.push({ anchor: 'beforeIqamah', offsetMin: 5, durationMin: 2 }); })}><IconPlus size={14} />موعد آخر</Btn></div>
                  </div>
                </Field>
                <Field label="الصلوات">
                  <div className="flex flex-wrap gap-1.5">
                    {PRAYER_KEYS.map((p) => {
                      const on = (a.prayers ?? PRAYER_KEYS).includes(p);
                      return <button key={p} onClick={() => setA(a.id, (b) => { const cur = b.prayers ?? [...PRAYER_KEYS]; const nx = on ? cur.filter((x) => x !== p) : [...cur, p]; b.prayers = nx.length ? PRAYER_KEYS.filter((x) => nx.includes(x)) : cur; })}
                        className={`h-8 rounded-lg border px-3 text-[12.5px] font-bold ${on ? 'border-teal bg-teal-soft text-teal' : 'border-line text-ink2'}`}>{PRAYER_AR[p]}</button>;
                    })}
                  </div>
                </Field>
                <p className="m-0 text-[12px] leading-6 text-muted">«قبل الإقامة» يظهر في وقت انتظار الإقامة ويتوقف قبل العد التنازلي الأخير. لا يظهر الإعلان فوق الأذان أو الشاشة السوداء أو الأذكار، لذا «بعد الأذكار» يبدأ بعد انتهائها.</p>
              </div>
            ) : (
            <Field label="أوقات العرض" hint="يمكن إضافة أكثر من وقت في اليوم.">
              <div className="flex flex-wrap items-center gap-2">
                {a.times.map((t, k) => (
                  <span key={k} className="inline-flex items-center gap-1">
                    <span className="w-[120px]"><TimeInput value={t} allowEmpty={false} onCommit={(v) => setA(a.id, (b) => { b.times[k] = v; })} /></span>
                    {a.times.length > 1 && <button aria-label="حذف الوقت" onClick={() => setA(a.id, (b) => { b.times.splice(k, 1); })} className="h-8 w-8 rounded-lg text-rose hover:bg-[#FDECEA]">×</button>}
                  </span>
                ))}
                <Btn small onClick={() => setA(a.id, (b) => { b.times.push(b.times[b.times.length - 1] ?? '20:00'); })}><IconPlus size={14} />وقت آخر</Btn>
              </div>
            </Field>
            )}
            <Grid cols={3}>
{a.mode !== 'prayer' && (
              <Field label="مدة البقاء (دقيقة)" hint="أي رقم، مثل 0.5 أو 3 أو 10.">
                <input className="h-11 w-full rounded-xl border border-line px-3 text-center outline-none focus:border-teal" dir="ltr" inputMode="decimal" defaultValue={String(a.durationMin)} data-testid={`ann-dur-${i}`}
                  onBlur={(e) => { const n = Number(e.target.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[٫,]/g, '.')); if (Number.isFinite(n) && n > 0) setA(a.id, (b) => { b.durationMin = Math.round(n * 100) / 100; }); else e.target.value = String(a.durationMin); }} />
              </Field>
              )}
              <Field label="من تاريخ (اختياري)"><div className="flex gap-1"><DateInput testId={`ann-from-${i}`} value={a.fromDate} onCommit={(v) => setA(a.id, (b) => { b.fromDate = v; })} />{a.fromDate && <button className="px-2 text-muted" onClick={() => setA(a.id, (b) => { b.fromDate = ''; })}>×</button>}</div></Field>
              <Field label="إلى تاريخ (اختياري)"><div className="flex gap-1"><DateInput value={a.toDate} onCommit={(v) => setA(a.id, (b) => { b.toDate = v; })} />{a.toDate && <button className="px-2 text-muted" onClick={() => setA(a.id, (b) => { b.toDate = ''; })}>×</button>}</div></Field>
            </Grid>
            <Field label="الأيام">
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => setA(a.id, (b) => { b.days = 'all'; })} className={`h-8 rounded-lg border px-3 text-[12.5px] font-bold ${a.days === 'all' ? 'border-teal bg-teal text-white' : 'border-line text-ink2'}`}>كل يوم</button>
                {WEEKDAYS_AR.map((d, k) => {
                  const on = Array.isArray(a.days) && a.days.includes(k);
                  return <button key={k} onClick={() => setA(a.id, (b) => { const cur = Array.isArray(b.days) ? b.days : []; const nx = on ? cur.filter((x) => x !== k) : [...cur, k].sort(); b.days = nx.length ? nx : 'all'; })}
                    className={`h-8 rounded-lg border px-2.5 text-[12.5px] font-bold ${on ? 'border-teal bg-teal-soft text-teal' : 'border-line text-ink2'}`}>{d}</button>;
                })}
              </div>
            </Field>
          </div>
        </Card>
      ))}
    </div>
  );
}

/** A small number field: any number (Arabic digits, decimals), saved when leaving the field. */
function NumIn({ value, min, onCommit, testId }: { value: number; min: number; onCommit: (v: number) => void; testId?: string }) {
  return (
    <input className="h-9 w-[70px] rounded-lg border border-line px-2 text-center outline-none focus:border-teal" dir="ltr" inputMode="decimal" defaultValue={String(value)} data-testid={testId}
      onBlur={(e) => { const n = Number(e.target.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[٫,]/g, '.')); if (Number.isFinite(n) && n >= min) onCommit(Math.round(n * 100) / 100); else e.target.value = String(value); }} />
  );
}
