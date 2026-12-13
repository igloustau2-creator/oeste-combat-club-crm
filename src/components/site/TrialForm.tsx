'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { submitTrial, type TrialResult } from '@/app/actions';

const EMPTY = { name: '', email: '', phone: '', discipline: 'Muay Thai', city: '', how_heard: 'instagram', minor: false, guardian: '', optin: false, wa: false, legal: false };

export function TrialForm() {
  const [f, setF] = useState(EMPTY);
  const [res, setRes] = useState<TrialResult | null>(null);
  const [sent, setSent] = useState<{ name: string; disc: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target instanceof HTMLInputElement && e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  if (res?.ok && sent) {
    return (
      <div className="ok">
        <h3>¡Hecho, {sent.name.split(' ')[0]}!</h3>
        <p>Te escribimos en menos de 24 horas para cerrar día y hora de tu clase de {sent.disc}. Trae ropa cómoda y agua; guantes y vendas te los dejamos.</p>
        {res.staff && (
          <p className="staff">Vista de staff: la solicitud entró al CRM como <b>{res.lead_id}</b> y se resolvió al contacto <Link href={`/contacts/${res.contact_id}`}>{res.contact_id}</Link> con <code>{res.method}</code> (pass {res.pass}).</p>
        )}
        <button type="button" className="ghost" onClick={() => { setF(EMPTY); setRes(null); setSent(null); }}>Reservar otra clase</button>
      </div>
    );
  }
  return (
    <form
      noValidate
      onSubmit={e => {
        e.preventDefault();
        start(async () => {
          const r = await submitTrial(f);
          setRes(r);
          if (r.ok) setSent({ name: f.name, disc: f.discipline === 'BJJ' ? 'jiu-jitsu brasileño' : f.discipline });
        });
      }}
    >
      <label>Nombre y apellidos<input autoComplete="name" required value={f.name} onChange={set('name')} /></label>
      <div className="row2">
        <label>Email<input type="email" autoComplete="email" inputMode="email" value={f.email} onChange={set('email')} /></label>
        <label>Móvil<input type="tel" autoComplete="tel" inputMode="tel" value={f.phone} onChange={set('phone')} /></label>
      </div>
      <div className="row2">
        <label>Disciplina<select value={f.discipline} onChange={set('discipline')}><option>MMA</option><option>Muay Thai</option><option value="BJJ">Jiu-jitsu brasileño</option><option>Boxeo</option><option>Kickboxing</option><option>Kids</option></select></label>
        <label>Localidad<input autoComplete="address-level2" placeholder="Pozuelo de Alarcón" value={f.city} onChange={set('city')} /></label>
      </div>
      <label>¿Cómo nos has conocido?<select value={f.how_heard} onChange={set('how_heard')}><option value="instagram">Instagram</option><option value="google">Google</option><option value="amigo/a">Un amigo o amiga</option><option value="flyer">Flyer</option><option value="tiktok">TikTok</option><option value="web">Otro</option></select></label>
      <label className="check"><input type="checkbox" checked={f.minor} onChange={set('minor')} /> La clase es para un menor de edad</label>
      {f.minor && <label>Nombre del adulto responsable<input value={f.guardian} onChange={set('guardian')} /></label>}
      <label className="check"><input type="checkbox" checked={f.optin} onChange={set('optin')} /> Quiero recibir por email novedades, seminarios y eventos</label>
      <label className="check"><input type="checkbox" checked={f.wa} onChange={set('wa')} /> Acepto que me escribáis por WhatsApp con novedades</label>
      <label className="check"><input type="checkbox" checked={f.legal} onChange={set('legal')} /> He leído la política de privacidad</label>
      <p className="legal">Oeste Combat Club trata tus datos para gestionar tu clase de prueba. Las casillas de novedades son opcionales y puedes retirarlas cuando quieras. Puedes ejercer tus derechos de acceso, rectificación y supresión escribiendo a recepción.</p>
      <p id="f-err" role="alert">{res && !res.ok ? res.errors?.join(' ') : ''}</p>
      <button className="red" type="submit" disabled={pending}>{pending ? 'Enviando…' : 'Reservar clase gratis'}</button>
    </form>
  );
}
