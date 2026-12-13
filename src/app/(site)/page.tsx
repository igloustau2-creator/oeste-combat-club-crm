import { NextClasses, Timetable } from '@/components/site/Timetable';
import { TrialForm } from '@/components/site/TrialForm';
import { SiteTop } from '@/components/site/SiteTop';

// The public website: Spanish only, prerendered. The timetable and trial form are the only
// interactive parts; the form writes a raw web lead that the CRM matches like any other row.
export default function Home() {
  return (
    <>
      <SiteTop />
      <div id="site">

<section className="hero band" id="inicio">
  <div className="wrap">
    <div>
      <h1>MMA, Muay Thai, boxeo, kickboxing y <em style={{ whiteSpace: 'nowrap' }}>jiu-jitsu</em> en Pozuelo</h1>
      <p className="lead">Grupos por nivel desde tu primer día, sparring solo cuando tú quieras y entrenadores que se saben tu nombre. La primera clase es gratis.</p>
      <div className="ctas"><a className="btn red" href="#prueba">Reserva tu clase de prueba</a><a className="btn" href="#horario">Ver horario</a></div>
      <div className="facts"><span><b>5</b>disciplinas</span><span><b>45</b>clases a la semana</span><span><b>180 m²</b>de tatami</span><span><b>Desde 6 años</b>programa Kids</span></div>
    </div>
    <div className="art">
      <svg viewBox="0 0 420 520" role="img" aria-label="Saco de boxeo colgado frente a la jaula del gimnasio">
        <defs>
          <linearGradient id="bag" x1="0" x2="1"><stop offset="0" stopColor="#2a2a2a"/><stop offset=".45" stopColor="#4a4a4a"/><stop offset="1" stopColor="#151515"/></linearGradient>
          <linearGradient id="band" x1="0" x2="1"><stop offset="0" stopColor="#b9231a"/><stop offset=".45" stopColor="#e8402f"/><stop offset="1" stopColor="#8e1810"/></linearGradient>
          <linearGradient id="floor" y1="0" y2="1"><stop offset="0" stopColor="#1b1b1b"/><stop offset="1" stopColor="#0d0d0d"/></linearGradient>
          <pattern id="mesh" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0h18M0 0v18" stroke="#2c2c2c" strokeWidth="1.4" fill="none"/></pattern>
        </defs>
        <rect x="0" y="0" width="420" height="400" fill="url(#mesh)"/>
        <path d="M60 40h300l40 40v280l-40 40H60L20 360V80z" fill="none" stroke="#333" strokeWidth="10"/>
        <rect x="0" y="400" width="420" height="120" fill="url(#floor)"/>
        <path d="M0 400h420" stroke="#d42a1e" strokeWidth="4"/>
        <ellipse cx="236" cy="470" rx="92" ry="14" fill="#000" opacity=".6"/>
        <g stroke="#9a9a9a" strokeWidth="5" fill="none">
          <path d="M236 0v40"/><ellipse cx="236" cy="52" rx="7" ry="11"/><ellipse cx="236" cy="72" rx="7" ry="11"/>
          <path d="M236 84l-48 44M236 84l48 44M236 84v40"/>
        </g>
        <path d="M168 128h136a14 14 0 0 1 14 14v262c0 22-26 36-82 36s-82-14-82-36V142a14 14 0 0 1 14-14z" fill="url(#bag)"/>
        <path d="M168 128h136a14 14 0 0 1 14 14v10H154v-10a14 14 0 0 1 14-14z" fill="#0b0b0b"/>
        <rect x="154" y="226" width="164" height="78" fill="url(#band)"/>
        <text x="236" y="280" textAnchor="middle" fontFamily="Anton,Impact,sans-serif" fontSize="44" fill="#fff" letterSpacing="1">OCC</text>
        <path d="M154 330h164M154 178h164" stroke="#111" strokeWidth="3"/>
        <path d="M290 150v248" stroke="#fff" strokeOpacity=".08" strokeWidth="10"/>
      </svg>
      <NextClasses />
    </div>
  </div>
</section>

<section className="band" id="disciplinas"><div className="wrap">
  <h2>Disciplinas</h2>
  <p>Cinco artes y un programa Kids, un mismo método: técnica primero, condición física después y contacto solo cuando estás preparado. Todas tienen grupo de Inicio.</p>
  <div className="discs">
    <div className="disc"><span className="tag">De pie y suelo</span><span className="disp">MMA</span><p>Golpeo, derribos y control en el suelo, en la jaula. Fundamentos para empezar, Pro para quien compite.</p><div className="meter" aria-label="Intensidad 5 de 5"><i className="on" /><i className="on" /><i className="on" /><i className="on" /><i className="on" /></div></div>
    <div className="disc"><span className="tag">El arte de las ocho armas</span><span className="disp">Muay Thai</span><p>Puños, patadas, codos, rodillas y clinch. La clase de 19:00 es la más llena del gimnasio.</p><div className="meter" aria-label="Intensidad 4 de 5"><i className="on" /><i className="on" /><i className="on" /><i className="on" /><i /></div></div>
    <div className="disc"><span className="tag">Gi y No-Gi</span><span className="disp">Jiu-jitsu brasileño</span><p>Palancas, estrangulaciones y paciencia. Open mat los viernes por la noche y los sábados por la mañana.</p><div className="meter" aria-label="Intensidad 3 de 5"><i className="on" /><i className="on" /><i className="on" /><i /><i /></div></div>
    <div className="disc"><span className="tag">Técnica y sparring</span><span className="disp">Boxeo</span><p>Guardia, juego de pies y manos rápidas. A primera hora para quien entrena antes de trabajar.</p><div className="meter" aria-label="Intensidad 4 de 5"><i className="on" /><i className="on" /><i className="on" /><i className="on" /><i /></div></div>
    <div className="disc"><span className="tag">Cardio con técnica</span><span className="disp">Kickboxing</span><p>Combinaciones de puño y pierna con mucho saco. El Cardio del mediodía cabe en tu pausa de la comida.</p><div className="meter" aria-label="Intensidad 3 de 5"><i className="on" /><i className="on" /><i className="on" /><i /><i /></div></div>
    <div className="disc"><span className="tag">De 6 a 13 años</span><span className="disp">Kids</span><p>BJJ y kickboxing por edades, de lunes a viernes a las 17:30. Respeto, coordinación y confianza, sin golpes a la cabeza.</p><div className="meter" aria-label="Intensidad 2 de 5"><i className="on" /><i className="on" /><i /><i /><i /></div></div>
  </div>
</div></section>

<section className="band ttband" id="horario"><div className="wrap">
  <h2>Horario semanal</h2>
  <Timetable />
  <p style={{ marginTop: '12px', fontSize: '15px' }}>Abierto de lunes a viernes de 7:00 a 22:30 y sábados de 9:30 a 13:30. Fuera de clase, la sala de sacos está libre para socios.</p>
</div></section>

<section className="band" id="tarifas"><div className="wrap">
  <h2>Tarifas</h2>
  <p>Sin matrícula y sin permanencia. Todas las tarifas dan acceso a todas las disciplinas de adultos.</p>
  <div className="plans">
    <div className="plan"><h3>Clase suelta</h3><div className="price">15€</div><ul><li>Cualquier clase de adultos</li><li>Ideal si vienes de visita</li></ul></div>
    <div className="plan"><h3>Bono 10 clases</h3><div className="price">90€</div><ul><li>Válido 2 meses</li><li>Para horarios irregulares</li></ul></div>
    <div className="plan hot"><span className="ribbon">La más elegida</span><h3>Mensual ilimitado</h3><div className="price">69€ <small>/ mes</small></div><ul><li>Todas las clases, todas las disciplinas</li><li>Sala de sacos libre</li><li>Pausa por lesión incluida</li></ul></div>
    <div className="plan"><h3>Trimestral ilimitado</h3><div className="price">189€</div><ul><li>Sale a 63€ al mes</li><li>Todo lo del mensual</li></ul></div>
    <div className="plan"><h3>Kids mensual</h3><div className="price">45€ <small>/ mes</small></div><ul><li>De 6 a 13 años</li><li>Dos clases a la semana</li></ul></div>
  </div>
  <div className="policy">
    <div><b>Pausa por lesión</b>Congela tu cuota hasta dos meses con un informe médico. Vuelves al mismo precio.</div>
    <div><b>Familias</b>10% de descuento en la segunda cuota del mismo hogar, de adultos o Kids.</div>
    <div><b>Material</b>Te prestamos guantes, vendas y kimono en tu clase de prueba. Después, tienda en recepción.</div>
  </div>
</div></section>

<section className="band dark" id="equipo"><div className="wrap">
  <h2>El equipo</h2>
  <p style={{ color: '#cfcfcf' }}>Cuatro entrenadores, cada uno a cargo de su disciplina, con grupos pequeños y seguimiento de cada alumno.</p>
  <div className="coaches">
    <div className="coach"><img src="/img/coach-toni.jpg" alt="Kru Toni, entrenador de Muay Thai y Kickboxing" width="600" height="400" loading="lazy" /><span className="tag">Muay Thai y Kickboxing</span><h3>Kru Toni</h3><p style={{ color: '#cfcfcf' }}>Clases de mucha técnica, mucho clinch y sparring controlado. Lleva el grupo Avanzado y el Cardio del mediodía.</p></div>
    <div className="coach"><img src="/img/coach-iratxe.jpg" alt="Prof. Iratxe, entrenadora de jiu-jitsu brasileño" width="600" height="400" loading="lazy" /><span className="tag">Jiu-jitsu brasileño y Kids</span><h3>Prof. Iratxe</h3><p style={{ color: '#cfcfcf' }}>Responsable de BJJ Gi, No-Gi y del programa Kids. Sus open mats son el punto de encuentro de los sábados.</p></div>
    <div className="coach"><img src="/img/coach-rai.jpg" alt="Coach Rai, entrenador de MMA" width="600" height="400" loading="lazy" /><span className="tag">MMA</span><h3>Coach Rai</h3><p style={{ color: '#cfcfcf' }}>Prepara al grupo de competición y da los Fundamentos de primera hora, donde empieza casi todo el mundo.</p></div>
    <div className="coach"><img src="/img/coach-paco.jpg" alt="Míster Paco, entrenador de boxeo" width="600" height="400" loading="lazy" /><span className="tag">Boxeo</span><h3>Míster Paco</h3><p style={{ color: '#cfcfcf' }}>Guardia, juego de pies y paciencia. Si quieres aprender a boxear de verdad, empieza a las 7:30.</p></div>
  </div>
</div></section>

<section className="band" id="primera-clase"><div className="wrap">
  <h2>Tu primera clase</h2>
  <div className="steps">
    <div><h3>Reserva</h3>Rellena el formulario y te confirmamos día y hora por email o WhatsApp en menos de 24 horas.</div>
    <div><h3>Llega 10 minutos antes</h3>Ropa cómoda, agua y chanclas. Vestuarios con duchas y taquillas.</div>
    <div><h3>Entrena en tu nivel</h3>Grupo de Inicio, sin sparring. Guantes, vendas y kimono de préstamo.</div>
    <div><h3>Decide sin prisa</h3>Si te gusta, eliges tarifa. Si no, no te volveremos a escribir sin tu permiso.</div>
  </div>
</div></section>

<section className="band" id="kids" style={{ background: '#fff' }}><div className="wrap split">
  <div>
    <h2>Kids, de 6 a 13 años</h2>
    <p>BJJ y kickboxing adaptados por edades, de lunes a viernes a las 17:30. Disciplina, respeto y mucha energía bien gastada, sin golpes a la cabeza.</p>
    <p>La reserva la hace siempre un adulto responsable. Los datos de los menores solo se usan para gestionar sus clases: nunca reciben comunicaciones comerciales.</p>
    <a className="btn red" href="#prueba">Clase de prueba Kids</a>
  </div>
  <div className="facil">
    <div><b>180 m²</b>de tatami</div><div><b>1</b>jaula octogonal</div><div><b>1</b>ring de boxeo</div><div><b>14</b>sacos y peras</div><div><b>2</b>vestuarios con duchas</div><div><b>45</b>clases a la semana</div>
  </div>
</div></section>

<section className="band trial" id="prueba"><div className="wrap split">
  <div>
    <h2>Primera clase gratis</h2>
    <p style={{ fontSize: '19px' }}>Elige disciplina y te buscamos hueco esta misma semana. Sin compromiso y sin tarjeta.</p>
  </div>
  <div>
    <TrialForm />
  </div>
</div></section>

<section className="band faq" id="faq"><div className="wrap">
  <h2>Preguntas frecuentes</h2>
  <details><summary>¿Cómo reservo mis clases?</summary><p>Desde la app del club, entrando con tu número de móvil. Reserva hasta una hora antes y, si no puedes venir, cancela para liberar tu plaza. Las clases Kids las reserva el adulto desde su propia cuenta.</p></details>
  <details><summary>¿Necesito experiencia o estar en forma?</summary><p>No. Todas las disciplinas tienen grupo de Inicio y la forma física llega entrenando, no antes.</p></details>
  <details><summary>¿Tengo que hacer sparring?</summary><p>Nunca es obligatorio. Hay clases específicas de sparring y solo entras cuando tu entrenador y tú lo veis claro.</p></details>
  <details><summary>¿Qué llevo a la primera clase?</summary><p>Ropa de deporte, agua y chanclas. Guantes, vendas y kimono te los prestamos.</p></details>
  <details><summary>¿Desde qué edad pueden entrenar los niños?</summary><p>Desde los 6 años en el programa Kids. A partir de los 14 pueden entrar en grupos de Inicio de adultos con autorización.</p></details>
  <details><summary>¿Puedo pausar la cuota si me lesiono?</summary><p>Sí, hasta dos meses con informe médico, sin perder tu precio.</p></details>
  <details><summary>¿Hay permanencia?</summary><p>No. La mensual se renueva cada mes y puedes darte de baja avisando antes del día 25.</p></details>
</div></section>

<section className="band dark" id="contacto"><div className="wrap">
  <h2>Contacto</h2>
  <div className="contact">
    <div><b>Dónde</b>Pozuelo de Alarcón, 28223 (Madrid)<br />Aparcamiento gratuito en la calle</div>
    <div><b>Horario de recepción</b>Lunes a viernes 7:00–22:30<br />Sábados 9:30–13:30 · Domingos cerrado</div>
    <div><b>Escríbenos</b>WhatsApp y teléfono: 600 000 000<br />hola@oestecombatclub.es</div>
    <div><b>Síguenos</b>Instagram y TikTok: @oestecombatclub</div>
  </div>
</div></section>
<footer className="band" style={{ paddingBlock: '22px' }}><div className="wrap"><span>© 2026 Oeste Combat Club · Pozuelo de Alarcón</span><span>Aviso legal · Privacidad · Cookies</span><a href="/staff">Acceso staff</a></div></footer>

      </div>
    </>
  );
}
