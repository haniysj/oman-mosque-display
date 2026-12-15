import { useEffect, useRef, useState } from 'react';
import type { AppConfig, HijriSettings, IqamahRule, PrayerKey, PrayerSchedule, SleepPeriod, SleepSettings } from '../../domain/types';
import { PRAYER_KEYS } from '../../domain/types';
import { DEFAULT_IQAMAH_DELAYS, defaultConfig } from '../../domain/defaults';
import { buildDayPlan } from '../../core/iqamah';
import { addDays, formatGregorianAr, formatTimestamp, muscatDateKey, toDigits, WEEKDAYS_AR, weekdayOf } from '../../core/time';
import { HIJRI_MONTHS_AR, formatHijriAr, hijriFor, hijriMonthOf, setHijriMonthLength, toHijri } from '../../core/hijri';
import { editConfig, useEditCfg, useEditReady, useEditSchedule } from './editTarget';
import { now } from '../../services/clock';
import { getGlobalHijri, setGlobalHijri } from '../../services/cloud';
import { updateConfig, useApp } from '../../store/appStore';
import { Badge, Btn, Card, DateInput, Field, Grid, Note, NumberInput, Select, TextInput, TimeInput, Toggle } from './kit';
import { IconPlus, IconRestore, IconTrash } from '../common/icons';

const P_AR: Record<PrayerKey, string> = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const HOW_AR: Record<string, string> = { exception: 'استثناء بتاريخ', lock: 'مثبّت', record: 'من الجدول', weekday: 'قاعدة يوم', fixed: 'وقت ثابت', delay: 'بعد الأذان', friday: 'إعداد الجمعة', 'friday-fallback': 'مؤقت (الجمعة غير مضبوطة)' };

function RuleEditor({ rule, onChange }: { rule: IqamahRule; onChange: (r: IqamahRule) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Select value={rule.mode} onChange={(mode) => onChange({ ...rule, mode })} options={[{ value: 'delay', label: 'دقائق بعد الأذان' }, { value: 'fixed', label: 'وقت ثابت' }]} />
      {rule.mode === 'delay'
        ? <NumberInput value={rule.delay} min={0} max={180} suffix="دقيقة" onCommit={(delay) => onChange({ ...rule, delay })} />
        : <TimeInput value={rule.fixedTime} onCommit={(fixedTime) => onChange({ ...rule, fixedTime })} />}
    </div>
  );
}

function TodayPreview({ cfg, schedule }: { cfg: AppConfig; schedule: PrayerSchedule | null }) {
  const [offset, setOffset] = useState(0);
  const date = addDays(muscatDateKey(now()), offset);
  const rec = schedule?.days[date];
  if (!rec) return <Note tone="warn">لا توجد مواقيت لتاريخ {date} في جدول ولاية هذا المسجد — لا يمكن عرض المعاينة.</Note>;
  const plan = buildDayPlan(rec, cfg);
  const f = (ms: number) => { const t = formatTimestamp(ms, cfg.display.timeFormat, 'western'); return `${t.text} ${t.period}`; };
  return (
    <Card title={<>معاينة <bdi dir="ltr">{date}</bdi> — {WEEKDAYS_AR[weekdayOf(date)]}</>} actions={
      <>
        <Btn small onClick={() => setOffset(offset - 1)}>اليوم السابق</Btn>
        <Btn small onClick={() => setOffset(0)}>اليوم</Btn>
        <Btn small onClick={() => setOffset(offset + 1)}>اليوم التالي</Btn>
      </>
    }>
      <div className="overflow-x-auto">
        <table className="w-full text-[14px]" data-testid="iq-preview">
          <thead><tr className="text-muted"><th className="py-1 text-right">الصلاة</th><th>الأذان</th><th>الإقامة</th><th>المصدر</th></tr></thead>
          <tbody>
            {PRAYER_KEYS.map((k) => (
              <tr key={k} className="border-t border-line">
                <td className="py-1.5 font-bold">{k === 'dhuhr' && plan.isFriday ? cfg.friday.label : P_AR[k]}</td>
                <td className="whitespace-nowrap text-center">{f(plan.adhan[k])}</td>
                <td className="whitespace-nowrap text-center font-bold">{f(plan.iqamah[k].at)}</td>
                <td className="text-center"><Badge tone={plan.iqamah[k].how === 'friday-fallback' ? 'saffron' : 'muted'}>{HOW_AR[plan.iqamah[k].how]}</Badge></td>
              </tr>
            ))}
            <tr className="border-t border-line text-ink2"><td className="py-1.5">الضحى</td><td className="text-center">—</td><td className="text-center">{f(plan.duha)}</td><td className="text-center"><Badge tone="muted">بعد الشروق</Badge></td></tr>
          </tbody>
        </table>
      </div>
      {plan.warnings.length > 0 && <div className="mt-3"><Note tone="warn"><ul className="m-0 list-disc pr-5">{plan.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></Note></div>}
    </Card>
  );
}

/** Iqamah settings of the mosque chosen in «المسجد الذي تعدّله» (each mosque has its own). */
export function IqamahSection() {
  const cfg = useEditCfg();
  const schedule = useEditSchedule();
  if (!useEditReady()) return null;
  return <div className="flex flex-col gap-4"><IqamahEditor cfg={cfg} schedule={schedule} set={editConfig} /></div>;
}

function IqamahEditor({ cfg, schedule, set }: { cfg: AppConfig; schedule: PrayerSchedule | null; set: (fn: (c: AppConfig) => void) => void }) {
  const iq = cfg.iqamah;
  const [wd, setWd] = useState(4);
  const [exDate, setExDate] = useState(muscatDateKey(now()));
  const [exPrayer, setExPrayer] = useState<PrayerKey | 'jumuah'>('fajr');
  const [exTime, setExTime] = useState('');

  return (
    <>
      <TodayPreview cfg={cfg} schedule={schedule} />
      <Card title="الإقامة اليومية" actions={<Btn small kind="ghost" onClick={() => set((c) => { c.iqamah.rules = defaultConfig().iqamah.rules; })}><IconRestore size={16} />استعادة الافتراضي</Btn>}>
        <p className="m-0 mb-3 text-[13px] text-muted">الإقامة = وقت الأذان + التأخير، أو وقت ثابت. القيم الافتراضية للعرض فقط: {PRAYER_KEYS.map((k) => `${P_AR[k]} ${DEFAULT_IQAMAH_DELAYS[k]}`).join('، ')} دقيقة.</p>
        <div className="flex flex-col gap-2">
          {PRAYER_KEYS.map((k) => {
            const lock = iq.locks?.[k];
            const locked = !!lock?.enabled;
            return (
              <div key={k} className={`grid grid-cols-1 items-start gap-2 rounded-xl border p-2 sm:grid-cols-[170px_1fr] ${locked ? 'border-teal/50 bg-teal-soft/30' : 'border-line'}`}>
                <div className="flex flex-col gap-1.5">
                  <b className="text-[15px] text-ink">{P_AR[k]}</b>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[13px] font-bold text-ink2">
                    <input type="checkbox" className="accent-[#1F7A6D]" checked={locked}
                      onChange={(e) => set((c) => { c.iqamah.locks = { ...(c.iqamah.locks ?? {}), [k]: { enabled: e.target.checked, time: c.iqamah.locks?.[k]?.time || '' } }; })} />
                    تثبيت موعد الإقامة
                  </label>
                  {locked && <TimeInput value={lock?.time ?? ''} onCommit={(time) => set((c) => { c.iqamah.locks = { ...(c.iqamah.locks ?? {}), [k]: { enabled: true, time } }; })} />}
                </div>
                <div className={locked ? 'pointer-events-none opacity-40' : ''} aria-disabled={locked}>
                  <RuleEditor rule={iq.rules[k]} onChange={(r) => set((c) => { c.iqamah.rules[k] = r; })} />
                  {locked && <p className="m-0 mt-1 text-[12px] text-ink2">موقوف أثناء التثبيت — الإقامة {lock?.time ? `ثابتة على ${lock.time}` : 'بانتظار اختيار الوقت'} كل يوم{k === 'dhuhr' ? ' (الجمعة لها إعداد مستقل)' : ''}.</p>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="قواعد خاصة بأيام الأسبوع">
        <p className="m-0 mb-3 text-[13px] text-muted">تُطبّق بدلاً من الإقامة اليومية في اليوم المحدد فقط (الجمعة لها قسم مستقل).</p>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {WEEKDAYS_AR.map((n, i) => (
            <button key={i} onClick={() => setWd(i)} className={`h-9 rounded-full border px-3 text-[13px] font-bold ${wd === i ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink2'}`}>
              {n}{iq.weekdayRules[i] && Object.keys(iq.weekdayRules[i]!).length ? ' •' : ''}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          {PRAYER_KEYS.map((k) => {
            const r = iq.weekdayRules[wd]?.[k];
            return (
              <div key={k} className="grid grid-cols-1 items-center gap-2 rounded-xl border border-line p-2 sm:grid-cols-[120px_1fr_auto]">
                <b className="text-[14px] text-ink">{P_AR[k]}</b>
                {r ? <RuleEditor rule={r} onChange={(nr) => set((c) => { c.iqamah.weekdayRules[wd] = { ...c.iqamah.weekdayRules[wd], [k]: nr }; })} />
                  : <span className="text-[13px] text-muted">يستخدم الإقامة اليومية</span>}
                {r ? <Btn small kind="danger" onClick={() => set((c) => { const m = { ...c.iqamah.weekdayRules[wd] }; delete m[k]; c.iqamah.weekdayRules[wd] = m; })}><IconTrash size={14} />حذف</Btn>
                  : <Btn small onClick={() => set((c) => { c.iqamah.weekdayRules[wd] = { ...c.iqamah.weekdayRules[wd], [k]: { ...c.iqamah.rules[k] } }; })}><IconPlus size={14} />قاعدة خاصة</Btn>}
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="استثناءات بتاريخ محدد">
        <p className="m-0 mb-3 text-[13px] text-muted">أعلى أولوية: تحدد وقت الإقامة لصلاة واحدة في تاريخ واحد (مثل العيد أو مناسبة).</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <input type="date" dir="ltr" className="h-11 rounded-xl border border-line px-3" value={exDate} onChange={(e) => setExDate(e.target.value)} />
          <Select value={exPrayer} onChange={setExPrayer} options={[...PRAYER_KEYS.map((k) => ({ value: k as PrayerKey | 'jumuah', label: P_AR[k] })), { value: 'jumuah', label: 'الجمعة' }]} />
          <TimeInput value={exTime} onCommit={setExTime} />
          <Btn kind="primary" disabled={!exDate || !exTime} onClick={() => { set((c) => { c.iqamah.dateExceptions = [...c.iqamah.dateExceptions.filter((e) => !(e.date === exDate && e.prayer === exPrayer)), { id: `ex-${Date.now()}`, date: exDate, prayer: exPrayer, time: exTime }].sort((a, b) => a.date.localeCompare(b.date)); }); setExTime(''); }}><IconPlus size={16} />إضافة</Btn>
        </div>
        {iq.dateExceptions.length > 0 && (
          <ul className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0">
            {iq.dateExceptions.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-[14px]">
                <span><bdi dir="ltr">{e.date}</bdi> — إقامة {e.prayer === 'jumuah' ? 'الجمعة' : P_AR[e.prayer]} <b dir="ltr">{e.time}</b></span>
                <button className="rounded-lg p-1.5 text-rose hover:bg-rose-soft" aria-label="حذف الاستثناء" onClick={() => set((c) => { c.iqamah.dateExceptions = c.iqamah.dateExceptions.filter((x) => x.id !== e.id); })}><IconTrash size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

export function FridaySection() {
  const cfg = useEditCfg();
  const ready = useEditReady();
  const f = cfg.friday;
  const set = (fn: (c: typeof cfg) => void) => void editConfig((c) => { fn(c); c.friday.configured = true; });
  if (!ready) return null;
  return (
    <div className="flex flex-col gap-4">
      {!f.configured && f.enabled && (
        <Note tone="warn">لم تُحفظ إعدادات صلاة الجمعة بعد. إلى أن تُضبط، تُعرض إقامة الجمعة مؤقتاً بحسب إعداد الظهر مع هذا التنبيه. اضبط وقت الجمعة ثم اضغط «اعتماد إعدادات الجمعة».</Note>
      )}
      <Card title="صلاة الجمعة" actions={f.configured ? <Badge tone="teal">مضبوطة</Badge> : <Badge tone="saffron">غير مضبوطة</Badge>}>
        <div className="flex flex-col gap-3">
          <Toggle checked={f.enabled} onChange={(v) => set((c) => { c.friday.enabled = v; })} label="تفعيل وضع الجمعة" hint="يُفعَّل تلقائياً يوم الجمعة بتوقيت مسقط، ويعود العرض العادي يوم السبت." />
          <Grid>
            <Field label="اسم الصلاة على الشاشة"><TextInput value={f.label} onCommit={(v) => set((c) => { c.friday.label = v.trim() || 'الجمعة'; })} /></Field>
            <Field label="بداية صلاة الجمعة">
              <Select value={f.startMode} onChange={(v) => set((c) => { c.friday.startMode = v; })} options={[{ value: 'dhuhr', label: 'وقت الظهر من الجدول المعتمد' }, { value: 'fixed', label: 'وقت ثابت يحدده المسجد' }]} />
            </Field>
            {f.startMode === 'fixed' && <Field label="وقت بداية الجمعة (الأذان)"><TimeInput value={f.startTime} onCommit={(v) => set((c) => { c.friday.startTime = v; })} /></Field>}
            <Field label="إقامة الجمعة" hint="مستقلة تماماً عن إعداد إقامة الظهر.">
              <RuleEditor rule={f.iqamah} onChange={(r) => set((c) => { c.friday.iqamah = r; })} />
            </Field>
            <Field label="صف الإقامة يوم الجمعة">
              <Select value={f.rowMode} onChange={(v) => set((c) => { c.friday.rowMode = v; })} options={[{ value: 'replace', label: '«إقامة الجمعة» بدل «إقامة الظهر»' }, { value: 'relabel', label: '«إقامة الظهر / الجمعة»' }]} />
            </Field>
            <Field label="مدة الشاشة السوداء بعد إقامة الجمعة"><NumberInput value={f.quietMinutes} min={0} max={90} suffix="دقيقة" onCommit={(v) => set((c) => { c.friday.quietMinutes = v; })} /></Field>
            <Field label="مدة الأذكار بعد الجمعة"><NumberInput value={f.adhkarMinutes} min={0} max={60} suffix="دقيقة" onCommit={(v) => set((c) => { c.friday.adhkarMinutes = v; })} /></Field>
            <Field label="إعلان يظهر يوم الجمعة (اختياري)" wide><TextInput value={f.announcement} maxLength={120} placeholder="مثال: خطبة الجمعة بعنوان …" onCommit={(v) => set((c) => { c.friday.announcement = v; })} /></Field>
          </Grid>
          <Toggle checked={f.countdownEnabled} onChange={(v) => set((c) => { c.friday.countdownEnabled = v; })} label="العد التنازلي للجمعة" hint="عرض العد التنازلي (60 ثانية) قبل أذان الجمعة وإقامتها." />
          <Toggle checked={f.themeVariation} onChange={(v) => set((c) => { c.friday.themeVariation = v; })} label="مظهر مميز يوم الجمعة" hint="ألوان ذهبية أدفأ قليلاً يوم الجمعة." />
          {!f.configured && <div><Btn kind="teal" onClick={() => set(() => undefined)}>اعتماد إعدادات الجمعة</Btn></div>}
        </div>
      </Card>
    </div>
  );
}

/**
 * «التاريخ الهجري لكل المساجد»: one setting for the whole platform, edited by the general administrator
 * (saved to the cloud; every mosque screen takes it within 5 minutes).
 */
export function HijriSection() {
  const local = useApp((s) => s.config);
  const [h, setH] = useState<HijriSettings | null>(null);
  const [state, setState] = useState<'' | 'saving' | 'saved' | 'error'>('');
  const [err, setErr] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let off = false;
    getGlobalHijri().then((g) => { if (!off) setH({ ...local.hijri, ...(g?.value ?? {}) }); }).catch(() => { if (!off) setH({ ...local.hijri }); });
    return () => { off = true; if (timer.current) clearTimeout(timer.current); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!h) return <Note>جارٍ تحميل إعداد التاريخ الهجري…</Note>;
  const update = (fn: (x: HijriSettings) => void) => {
    const next = { ...h, monthStarts: { ...(h.monthStarts ?? {}) } }; fn(next); setH(next);
    if (!local.hijri.own) void updateConfig((c) => { c.hijri = { ...c.hijri, ...next, own: false }; }); // this screen shows it at once (unless its mosque has its own)
    setState('saving'); setErr('');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setGlobalHijri(next).then(() => setState('saved'), (e) => { setState('error'); setErr((e as Error).message); }); }, 700);
  };
  return (
    <Card title="التاريخ الهجري — لكل المساجد" actions={state === 'saving' ? <Badge tone="saffron">جارٍ الحفظ…</Badge> : state === 'saved' ? <Badge tone="teal">محفوظ لكل المساجد</Badge> : state === 'error' ? <Badge tone="rose">لم يُحفظ</Badge> : undefined}>
      <div className="flex flex-col gap-3" data-testid="hijri-global">
        <Note>هذا الإعداد <b>لكل المساجد</b>: يصل إلى جميع شاشات المساجد خلال 5 دقائق، ما عدا مسجداً اختار مشرفه تقويماً خاصاً به (من «التاريخ الهجري للمسجد» داخل ملفه). يغيّر التاريخ الهجري المعروض فقط، ولا يؤثر على الميلادي ولا على المواقيت.</Note>
        {err && <Note tone="error">{err}</Note>}
        <HijriEditor h={h} digits={local.display.digits} update={update} shownLabel="المعروض على شاشات المساجد" />
      </div>
    </Card>
  );
}

/** «التاريخ الهجري للمسجد» (inside a mosque profile): follow the platform's setting, or this mosque's own. */
export function MosqueHijriSection() {
  const cfg = useEditCfg();
  const ready = useEditReady();
  const [g, setG] = useState<Partial<HijriSettings> | null>(null);
  useEffect(() => { let off = false; getGlobalHijri().then((x) => { if (!off) setG(x?.value ?? {}); }).catch(() => { if (!off) setG({}); }); return () => { off = true; }; }, []);
  if (!ready || !g) return null;
  const own = !!cfg.hijri.own;
  const effective: HijriSettings = own ? cfg.hijri : { ...cfg.hijri, ...g };
  const update = (fn: (x: HijriSettings) => void) => editConfig((c) => { const x = { ...c.hijri, monthStarts: { ...(c.hijri.monthStarts ?? {}) } }; fn(x); c.hijri = { ...x, own: true }; });
  return (
    <Card title="التاريخ الهجري لهذا المسجد">
      <div className="flex flex-col gap-3" data-testid="hijri-mosque">
        <Toggle checked={own} label="تقويم هجري خاص بهذا المسجد"
          hint={own ? 'التعديلات هنا لهذا المسجد فقط، ولا تتأثر بإعداد المشرف العام.' : 'المسجد يتبع الآن التاريخ الهجري الذي يضبطه المشرف العام لكل المساجد.'}
          onChange={(v) => editConfig((c) => { c.hijri = v ? { ...c.hijri, ...g, own: true } : { ...c.hijri, own: false }; })} />
        {own
          ? <HijriEditor h={effective} digits={cfg.display.digits} update={update} shownLabel="المعروض على شاشات هذا المسجد" />
          : <div className="rounded-xl border border-teal bg-teal-soft/40 p-3"><div className="text-[12px] text-muted">المعروض على شاشات هذا المسجد (إعداد المشرف العام)</div><div className="text-[18px] font-extrabold text-ink">{formatHijriAr(hijriFor(muscatDateKey(now()), effective), cfg.display.digits)}</div></div>}
      </div>
    </Card>
  );
}

/** The Hijri controls (± days, month 29/30, change at Maghrib) — shared by the platform and a mosque's own setting. */
function HijriEditor({ h, digits, update, shownLabel }: { h: HijriSettings; digits: AppConfig['display']['digits']; update: (fn: (x: HijriSettings) => void) => void; shownLabel: string }) {
  const today = muscatDateKey(now());
  const base = toHijri(today, 0);
  const adj = hijriFor(today, h);
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line p-3"><div className="text-[12px] text-muted">بدون تعديل ({base.method === 'umalqura' ? 'أم القرى' : 'جدولي'})</div><div className="text-[18px] font-bold text-ink2">{formatHijriAr(base, digits)}</div></div>
        <div className="rounded-xl border border-teal bg-teal-soft/40 p-3"><div className="text-[12px] text-muted">{shownLabel}</div><div className="text-[18px] font-extrabold text-ink">{formatHijriAr(adj, digits)}</div></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={() => update((x) => { x.adjustment = Math.max(-x.maxAdjustment, x.adjustment - 1); })} disabled={h.adjustment <= -h.maxAdjustment}>− يوم</Btn>
        <span className="min-w-[90px] text-center text-[20px] font-extrabold text-ink" dir="ltr">{h.adjustment > 0 ? '+' : ''}{toDigits(h.adjustment, 'western')}</span>
        <Btn onClick={() => update((x) => { x.adjustment = Math.min(x.maxAdjustment, x.adjustment + 1); })} disabled={h.adjustment >= h.maxAdjustment}>+ يوم</Btn>
        <Btn kind="ghost" onClick={() => update((x) => { x.adjustment = 0; })}><IconRestore size={16} />إعادة إلى صفر</Btn>
      </div>
      <Grid>
        <Field label="أقصى مدى للتعديل" hint="الافتراضي ±3 أيام، ويمكن توسيعه."><NumberInput value={h.maxAdjustment} min={3} max={10} suffix="أيام" onCommit={(v) => update((x) => { x.maxAdjustment = v; x.adjustment = Math.max(-v, Math.min(v, x.adjustment)); })} /></Field>
      </Grid>
      <HijriMonthLength h={h} digits={digits} update={update} />
      <Toggle checked={h.changeAtMaghrib} onChange={(v) => update((x) => { x.changeAtMaghrib = v; })} label="تغيير التاريخ الهجري عند المغرب" hint="يبدأ اليوم الهجري شرعاً بغروب الشمس. عند التفعيل يتقدم التاريخ الهجري المعروض بعد أذان المغرب." />
    </>
  );
}

export function QuietSection({ onPreview }: { onPreview: (slot: PrayerKey) => void }) {
  const cfg = useEditCfg();
  const ready = useEditReady();
  const q = cfg.quiet;
  const a = cfg.adhkar;
  const set = (fn: (c: typeof cfg) => void) => void editConfig(fn);
  const [pv, setPv] = useState<PrayerKey>('asr');
  if (!ready) return null;
  return (
    <div className="flex flex-col gap-4">
      <Card title="الشاشة السوداء بعد الإقامة">
        <div className="flex flex-col gap-3">
          <Toggle checked={q.enabled} onChange={(v) => set((c) => { c.quiet.enabled = v; })} label="تفعيل الشاشة السوداء" hint="عند حلول وقت الإقامة تختفي جميع العناصر وتصبح الشاشة سوداء تماماً، مع استمرار الحساب الداخلي للوقت." />
          <div className="text-[13px] font-bold text-ink2">مدة بقاء الشاشة السوداء لكل صلاة</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="quiet-minutes">
            {PRAYER_KEYS.map((k) => (
              <Field key={k} label={P_AR[k]}>
                <NumberInput value={q.minutesByPrayer?.[k] ?? q.minutes} min={1} max={60} suffix="دقيقة"
                  onCommit={(v) => set((c) => { c.quiet.minutesByPrayer = { ...(c.quiet.minutesByPrayer ?? {}), [k]: v }; })} />
              </Field>
            ))}
            <Field label="الجمعة" hint="تُضبط من قسم «الجمعة»."><div className="flex h-11 items-center text-[15px] font-bold text-ink">{cfg.friday.quietMinutes} دقيقة</div></Field>
          </div>
          <div className="text-[13px] font-bold text-ink2">الصلوات التي تُفعّل الشاشة السوداء والأذكار</div>
          <div className="flex flex-wrap gap-2">
            {([...Object.keys(P_AR), 'jumuah'] as (PrayerKey | 'jumuah')[]).map((k) => (
              <label key={k} className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-[14px] font-bold ${q.prayers[k] ? 'border-teal bg-teal-soft text-teal' : 'border-line bg-white text-muted'}`}>
                <input type="checkbox" className="accent-[#1F7A6D]" checked={q.prayers[k]} onChange={(e) => set((c) => { c.quiet.prayers[k] = e.target.checked; })} />
                {k === 'jumuah' ? 'الجمعة' : P_AR[k]}
              </label>
            ))}
          </div>
          <Note>الهواتف لا تعرض الشاشة السوداء ولا الأذكار أبداً؛ تبقى المواقيت والعد التنازلي ظاهرة. نوع الجهاز يُحدَّد تلقائياً ويمكن تغييره من «العرض».</Note>
          <Toggle checked={q.emergencyExit} onChange={(v) => set((c) => { c.quiet.emergencyExit = v; })} label="خروج طارئ" hint="الضغط على زر OK / Enter بجهاز التحكم 3 مرات خلال ثانيتين (أو 3 لمسات) ينهي الشاشة السوداء والأذكار الحالية فقط." />
        </div>
      </Card>

      <SleepCard />

      <Card title="الأذكار بعد الشاشة السوداء">
        <div className="flex flex-col gap-3">
          <Toggle checked={a.enabled} onChange={(v) => set((c) => { c.adhkar.enabled = v; })} label="عرض الأذكار" />
          <Grid>
            <Field label="مدة الأذكار"><NumberInput value={a.minutes} min={1} max={60} suffix="دقيقة" onCommit={(v) => set((c) => { c.adhkar.minutes = v; })} /></Field>
            <Field label="مدة كل ذكر (افتراضي)" hint="5 ثوانٍ على الأقل. ويمكن تحديد مدة مستقلة لكل ذكر من قسم «الأذكار»."><NumberInput value={a.defaultSeconds} min={5} suffix="ثانية" onCommit={(v) => set((c) => { c.adhkar.defaultSeconds = Math.round(v * 10) / 10; })} /></Field>
          </Grid>
          <Toggle checked={a.audio} onChange={(v) => set((c) => { c.adhkar.audio = v; })} label="الصوت" hint="لا يتضمن التطبيق أي ملفات صوتية؛ الإعداد محفوظ لاستخدام مستقبلي ولا يُشغَّل أي صوت." />
        </div>
      </Card>

      <Card title="معاينة التسلسل">
        <p className="m-0 mb-3 text-[13px] text-muted">تشغّل محاكاة تبدأ قبل الإقامة بـ 20 ثانية وتعرض: العد التنازلي ← الشاشة السوداء ← الأذكار ← العودة، بسرعة 10×. تتوقف المحاكاة تلقائياً بعد 30 دقيقة أو عند تحديث الصفحة.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={pv} onChange={setPv} options={PRAYER_KEYS.map((k) => ({ value: k, label: P_AR[k] }))} />
          <Btn kind="primary" onClick={() => onPreview(pv)}>تشغيل المعاينة</Btn>
        </div>
      </Card>
    </div>
  );
}

/** «الشاشة السوداء لتوفير الطاقة»: extra black-screen periods (e.g. 10 pm → 3 am), per mosque. */
function SleepCard() {
  const cfg = useEditCfg();
  const s: SleepSettings = cfg.quiet.sleep ?? { enabled: false, wakeForPrayers: true, periods: [] };
  const today = muscatDateKey(now());
  const set = (fn: (x: SleepSettings) => void) => editConfig((c) => {
    const x: SleepSettings = c.quiet.sleep ? { ...c.quiet.sleep, periods: [...(c.quiet.sleep.periods ?? [])] } : { enabled: false, wakeForPrayers: true, periods: [] };
    fn(x); c.quiet.sleep = x;
  });
  const setP = (id: string, fn: (p: SleepPeriod) => void) => set((x) => { x.periods = x.periods.map((p) => { if (p.id !== id) return p; const q = { ...p }; fn(q); return q; }); });
  const add = () => set((x) => {
    x.enabled = true;
    x.periods.push({ id: `sl-${Date.now().toString(36)}`, enabled: true, repeat: 'once', fromDate: today, from: '22:00', toDate: addDays(today, 1), to: '03:00' });
  });
  const valid = (p: SleepPeriod) => p.repeat === 'daily' ? p.from !== p.to : `${p.toDate}T${p.to}` > `${p.fromDate}T${p.from}`;
  const fmtD = (d: string) => `${WEEKDAYS_AR[weekdayOf(d)]} ${d}`;
  return (
    <Card title="الشاشة السوداء لتوفير الطاقة" actions={s.enabled && s.periods.some((p) => p.enabled) ? <Badge tone="teal">مفعّلة</Badge> : <Badge tone="muted">غير مفعّلة</Badge>}>
      <div className="flex flex-col gap-3" data-testid="sleep-card">
        <Note>فترات إضافية غير مرتبطة بالصلاة (مثلاً من 10 مساءً حتى 3 فجراً) تتحول فيها الشاشة إلى شاشة سوداء مع بقاء الساعة فقط — مثل الشاشة السوداء بعد الإقامة. خاصة بهذا المسجد.</Note>
        <Toggle checked={s.enabled} onChange={(v) => set((x) => { x.enabled = v; })} label="تفعيل فترات توفير الطاقة" />
        <Toggle checked={s.wakeForPrayers !== false} onChange={(v) => set((x) => { x.wakeForPrayers = v; })} label="إظهار الشاشة العادية عند الصلاة" hint="إذا وقع أذان داخل الفترة: تعود الشاشة العادية قبل الأذان بـ 10 دقائق، ثم الشاشة السوداء والأذكار المعتادة، ثم تعود فترة توفير الطاقة." />
        {s.periods.map((p, i) => (
          <div key={p.id} className={`rounded-xl border p-3 ${p.enabled ? 'border-teal/50 bg-teal-soft/30' : 'border-line bg-paper'}`} data-testid={`sleep-${i}`}>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 text-[14px] font-extrabold">
                <input type="checkbox" className="accent-[#1F7A6D]" checked={p.enabled} onChange={(e) => setP(p.id, (q) => { q.enabled = e.target.checked; })} />
                الفترة {i + 1}
              </label>
              <div className="w-[150px]"><Select value={p.repeat} onChange={(v) => setP(p.id, (q) => { q.repeat = v; })} options={[{ value: 'once', label: 'مرة واحدة' }, { value: 'daily', label: 'يومياً' }]} /></div>
              <span className="flex-1" />
              <Btn small kind="danger" onClick={() => set((x) => { x.periods = x.periods.filter((q) => q.id !== p.id); })}><IconTrash size={14} />حذف</Btn>
            </div>
            {p.repeat === 'once' ? (
              <Grid cols={4}>
                <Field label="من تاريخ"><DateInput value={p.fromDate} onCommit={(v) => setP(p.id, (q) => { q.fromDate = v; if (q.toDate < v) q.toDate = v; })} /></Field>
                <Field label="من الساعة"><TimeInput value={p.from} allowEmpty={false} onCommit={(v) => setP(p.id, (q) => { q.from = v; })} /></Field>
                <Field label="إلى تاريخ"><DateInput value={p.toDate} onCommit={(v) => setP(p.id, (q) => { q.toDate = v; })} /></Field>
                <Field label="إلى الساعة"><TimeInput value={p.to} allowEmpty={false} onCommit={(v) => setP(p.id, (q) => { q.to = v; })} /></Field>
              </Grid>
            ) : (
              <Grid cols={2}>
                <Field label="من الساعة"><TimeInput value={p.from} allowEmpty={false} onCommit={(v) => setP(p.id, (q) => { q.from = v; })} /></Field>
                <Field label="إلى الساعة" hint={p.to <= p.from ? 'إلى اليوم التالي' : undefined}><TimeInput value={p.to} allowEmpty={false} onCommit={(v) => setP(p.id, (q) => { q.to = v; })} /></Field>
              </Grid>
            )}
            <p className="m-0 mt-2 text-[12.5px] text-ink2">
              {!valid(p) ? <span className="font-bold text-rose">وقت النهاية يجب أن يكون بعد وقت البداية.</span>
                : p.repeat === 'once' ? <>من {fmtD(p.fromDate)} الساعة <bdi>{p.from}</bdi> حتى {fmtD(p.toDate)} الساعة <bdi>{p.to}</bdi>.</>
                : <>كل يوم من <bdi>{p.from}</bdi> حتى <bdi>{p.to}</bdi>{p.to <= p.from ? ' من اليوم التالي' : ''}.</>}
            </p>
          </div>
        ))}
        <div><Btn onClick={add}><IconPlus size={15} />إضافة فترة</Btn></div>
        <Note>الهواتف لا تعرض هذه الشاشة. للخروج منها مؤقتاً: «الخروج الطارئ» (OK ثلاث مرات) إن كان مفعّلاً.</Note>
      </div>
    </Card>
  );
}

/** «عدد أيام الشهر الهجري»: make the current (or next) Hijri month 29 or 30 days, as announced. */
function HijriMonthLength({ h, digits, update }: { h: HijriSettings; digits: AppConfig['display']['digits']; update: (fn: (x: HijriSettings) => void) => void }) {
  const today = muscatDateKey(now());
  const [which, setWhich] = useState<'cur' | 'next'>('cur');
  const cur = hijriMonthOf(today, h);
  const ref = which === 'cur' ? today : addDays(cur.start, cur.length);
  const mo = hijriMonthOf(ref, h);
  const name = `${HIJRI_MONTHS_AR[mo.m - 1]} ${toDigits(mo.y, digits)}هـ`;
  const fixed = !!h.monthStarts && Object.keys(h.monthStarts).length > 0;
  const choose = (len: 29 | 30) => update((x) => { x.monthStarts = setHijriMonthLength(ref, x, len); });
  const fmt = (k: string) => formatHijriAr(hijriFor(k, h), digits);
  const last = addDays(mo.start, mo.length - 1);
  return (
    <div className="rounded-xl border border-line p-3" data-testid="hijri-month-length">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <b className="text-[14px] text-ink">عدد أيام الشهر الهجري</b>
        <div className="flex gap-1 rounded-lg border border-line p-0.5">
          {(['cur', 'next'] as const).map((w) => (
            <button key={w} onClick={() => setWhich(w)} className={`h-7 rounded-md px-2.5 text-[12px] font-bold ${which === w ? 'bg-teal text-white' : 'text-ink2'}`}>{w === 'cur' ? 'الشهر الحالي' : 'الشهر القادم'}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-[150px] text-[16px] font-extrabold text-ink">{name}</span>
        {([29, 30] as const).map((n) => (
          <button key={n} data-testid={`hijri-len-${n}`} onClick={() => choose(n)}
            className={`h-10 rounded-xl border px-4 text-[14px] font-bold ${mo.length === n ? 'border-teal bg-teal text-white' : 'border-line bg-white text-ink2 hover:border-teal'}`}>{toDigits(n, digits)} يوماً</button>
        ))}
        {fixed && <Btn small kind="ghost" onClick={() => update((x) => { x.monthStarts = {}; })}><IconRestore size={14} />إعادة الأشهر إلى التقويم</Btn>}
      </div>
      <p className="m-0 mt-2 text-[12.5px] leading-6 text-ink2">
        آخر يوم في الشهر: <b>{fmt(last)}</b> ({formatGregorianAr(last, digits)}) — وبعده: <b>{fmt(addDays(last, 1))}</b>
      </p>
      {which === 'cur' && <p className="m-0 text-[12.5px] text-ink2">اليوم: <b>{fmt(today)}</b> — غداً: <b>{fmt(addDays(today, 1))}</b></p>}
      <p className="m-0 mt-1 text-[11.5px] text-muted">الشهر الهجري 29 أو 30 يوماً حسب إعلان رؤية الهلال. اختر العدد هنا فيتحدد بداية الشهر الذي يليه تلقائياً، ثم يكمل التقويم بعده.</p>
    </div>
  );
}
