import React from 'react';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { TransitionSeries, linearTiming } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { Bg, C, Caption, Cursor, FONT, Hi, Shot, Toast, clamp, useIn } from './ui';

const T = 12; // длина перехода
const box: React.CSSProperties = { fontFamily: FONT, color: C.text };

// 1. Заставка
const Title: React.FC = () => {
  const f = useCurrentFrame();
  const a = useIn(0, 12), b = useIn(10), c = useIn(40);
  return (
    <AbsoluteFill style={{ ...box, alignItems: 'center', justifyContent: 'center' }}>
      <Bg />
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <Img src={staticFile('icon.png')} style={{ width: 130, height: 130, transform: `scale(${a}) rotate(${(1 - a) * -20}deg)`, filter: 'drop-shadow(0 12px 30px rgba(139,92,246,.6))' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, opacity: b, transform: `translateY(${(1 - b) * 20}px)` }}>
          <span style={{ fontSize: 68, fontWeight: 800, letterSpacing: -1 }}>HSR Chest Overlay</span>
          <span style={{ fontSize: 30, fontWeight: 800, background: C.gold, color: '#2a1760', padding: '4px 14px', borderRadius: 12 }}>2.1</span>
        </div>
        <div style={{ fontSize: 28, color: C.dim, opacity: b }}>Карта сундуков поверх Honkai: Star Rail</div>
        <div style={{ marginTop: 18, fontSize: 26, fontWeight: 700, padding: '10px 24px', borderRadius: 999, border: `2px solid ${C.violet2}`, opacity: c, transform: `scale(${0.9 + 0.1 * c})`, boxShadow: `0 0 ${20 + 8 * Math.sin(f / 6)}px ${C.violet}66` }}>Как начать — за минуту</div>
      </div>
    </AbsoluteFill>
  );
};

// 2. Установка + предупреждение Windows
const Install: React.FC = () => {
  const f = useCurrentFrame();
  const file = interpolate(f, [0, 10, 52, 60], [0, 1, 1, 0], clamp);
  const dlg = interpolate(f, [55, 64, 160, 170], [0, 1, 1, 0], clamp);
  const more = f >= 103;
  const inst = interpolate(f, [168, 180], [0, 1], clamp);
  const prog = interpolate(f, [182, 222], [0, 100], clamp);
  const D = { x: 330, y: 70, w: 620, h: 370 };
  return (
    <AbsoluteFill style={box}>
      <Bg />
      {/* файл установщика */}
      <div style={{ position: 'absolute', left: 440, top: 150, width: 400, textAlign: 'center', opacity: file }}>
        <div style={{ width: 130, height: 130, margin: '0 auto', borderRadius: 22, background: 'rgba(255,255,255,.07)', border: '1px solid rgba(255,255,255,.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: f > 40 ? `0 0 0 4px ${C.gold}` : undefined }}>
          <Img src={staticFile('icon.png')} style={{ width: 92, height: 92 }} />
        </div>
        <div style={{ marginTop: 12, fontSize: 18, fontWeight: 600, whiteSpace: 'nowrap' }}>HSR-Chest-Overlay-Setup-2.1.0.exe</div>
      </div>
      {/* SmartScreen */}
      <div style={{ position: 'absolute', left: D.x, top: D.y, width: D.w, height: D.h, background: '#0f6cbd', opacity: dlg, transform: `scale(${0.96 + 0.04 * dlg})`, boxShadow: '0 30px 80px rgba(0,0,0,.6)', fontFamily: 'Arial, ' + FONT, color: '#fff' }}>
        <div style={{ position: 'absolute', left: 36, top: 34, fontSize: 31, fontWeight: 300 }}>Windows защитил ваш компьютер</div>
        <div style={{ position: 'absolute', left: 36, top: 92, width: 540, fontSize: 17, lineHeight: 1.45 }}>Фильтр SmartScreen в Microsoft Defender предотвратил запуск неопознанного приложения, которое может подвергнуть ваш компьютер риску.</div>
        {!more ? (
          <div style={{ position: 'absolute', left: 36, top: 186, fontSize: 17, textDecoration: 'underline', fontWeight: 700 }}>Подробнее</div>
        ) : (
          <div style={{ position: 'absolute', left: 36, top: 180, fontSize: 17, lineHeight: 1.7 }}>
            <div>Приложение: HSR-Chest-Overlay-Setup-2.1.0.exe</div>
            <div>Издатель: Неизвестный издатель</div>
          </div>
        )}
        <div style={{ position: 'absolute', left: 0, right: 0, top: D.h - 84, height: 1, background: 'rgba(255,255,255,.25)' }} />
        {more ? <div style={{ position: 'absolute', left: 184, top: D.h - 62, width: 250, height: 40, border: '2px solid #fff', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>Выполнить в любом случае</div> : null}
        <div style={{ position: 'absolute', left: 446, top: D.h - 62, width: 140, height: 40, border: '2px solid #fff', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, opacity: 0.85 }}>Не выполнять</div>
      </div>
      {/* окно установщика */}
      <div style={{ position: 'absolute', left: 340, top: 110, width: 600, height: 300, borderRadius: 18, background: 'rgba(30,18,66,.96)', border: '1px solid rgba(167,139,250,.35)', boxShadow: '0 30px 80px rgba(0,0,0,.6)', opacity: inst, transform: `translateY(${(1 - inst) * 30}px)`, padding: 32, boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Img src={staticFile('icon.png')} style={{ width: 56, height: 56 }} />
          <div style={{ fontSize: 26, fontWeight: 800 }}>Установка HSR Chest Overlay 2.1.0</div>
        </div>
        <div style={{ marginTop: 34, height: 14, borderRadius: 99, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}>
          <div style={{ width: `${prog}%`, height: '100%', background: `linear-gradient(90deg, ${C.violet}, ${C.violet2})` }} />
        </div>
        <div style={{ marginTop: 18, fontSize: 20, color: prog >= 100 ? C.green : C.dim, fontWeight: 600 }}>{prog >= 100 ? '✓ Готово — на рабочем столе появился ярлык' : prog > 0 ? `Установка… ${Math.round(prog)}%` : ' '}</div>
        <div style={{ position: 'absolute', right: 32, bottom: 28, padding: '10px 26px', borderRadius: 12, background: C.violet, fontWeight: 700, fontSize: 18, opacity: prog > 0 ? 0.5 : 1, boxShadow: f > 172 && f < 184 ? `0 0 0 4px ${C.gold}` : undefined }}>Установить</div>
      </div>
      <Cursor path={[[0, 900, 520], [34, 640, 220], [60, 640, 220], [92, 410, 266], [118, 410, 266], [146, 640, 398], [158, 640, 398], [174, 840, 380], [230, 840, 380]]} clicks={[38, 44, 98, 150, 178]} />
      <Caption step="Шаг 1" title="Скачайте и установите" subs={[[0, 'Запустите установщик HSR-Chest-Overlay-Setup-2.1.0.exe'], [58, 'Windows может предупредить — это нормально для новых программ'], [96, 'Нажмите «Подробнее» → «Выполнить в любом случае»'], [168, 'Нажмите «Установить» — права администратора не нужны']]} />
    </AbsoluteFill>
  );
};

// 3. Покупка ключа на FunPay
const PLANS: Array<[string, string]> = [['7 дней', '99 ₽'], ['14 дней', '149 ₽'], ['30 дней', '199 ₽'], ['Навсегда', '300 ₽']];
const Buy: React.FC = () => {
  const f = useCurrentFrame();
  const a = useIn(0), m = useIn(78);
  const L = { x: 130, y: 50, w: 500 };
  return (
    <AbsoluteFill style={box}>
      <Bg />
      <div style={{ position: 'absolute', left: L.x, top: L.y, width: L.w, height: 480, borderRadius: 20, background: 'rgba(24,14,54,.95)', border: '1px solid rgba(167,139,250,.3)', boxShadow: '0 24px 70px rgba(0,0,0,.5)', opacity: a, transform: `translateY(${(1 - a) * 30}px)` }}>
        <div style={{ position: 'absolute', left: 26, top: 24, display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 46, height: 46, borderRadius: 99, background: C.gold, color: '#2a1760', fontWeight: 800, fontSize: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Z</div>
          <div><div style={{ fontSize: 22, fontWeight: 800 }}>Zikzak283</div><div style={{ fontSize: 15, color: C.dim }}>продавец на FunPay</div></div>
        </div>
        <div style={{ position: 'absolute', left: 26, top: 92, fontSize: 20, fontWeight: 700 }}>HSR Chest Overlay — ключ активации</div>
        {PLANS.map((p, i) => {
          const sel = i === 3 && f >= 46;
          return (
            <div key={i} style={{ position: 'absolute', left: 26, top: 140 + i * 74, width: L.w - 52, height: 60, borderRadius: 14, background: sel ? 'rgba(245,196,81,.16)' : 'rgba(255,255,255,.05)', border: `2px solid ${sel ? C.gold : 'rgba(255,255,255,.1)'}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px', boxSizing: 'border-box' }}>
              <span style={{ fontSize: 21, fontWeight: 600 }}>{p[0]}{i === 3 ? <span style={{ marginLeft: 10, fontSize: 13, background: C.violet, padding: '3px 8px', borderRadius: 99, verticalAlign: 'middle' }}>выгоднее всего</span> : null}</span>
              <span style={{ fontSize: 22, fontWeight: 800, color: C.gold }}>{p[1]}</span>
            </div>
          );
        })}
      </div>
      <div style={{ position: 'absolute', left: 670, top: L.y, width: 480, height: 480, borderRadius: 20, background: 'rgba(24,14,54,.95)', border: '1px solid rgba(167,139,250,.3)', boxShadow: '0 24px 70px rgba(0,0,0,.5)', opacity: a }}>
        <div style={{ position: 'absolute', left: 24, top: 22, fontSize: 20, fontWeight: 800 }}>Сообщения</div>
        <div style={{ position: 'absolute', left: 24, right: 24, top: 64, height: 1, background: 'rgba(255,255,255,.1)' }} />
        <div style={{ position: 'absolute', left: 24, top: 96, width: 400, borderRadius: '16px 16px 16px 4px', background: 'rgba(139,92,246,.22)', border: '1px solid rgba(167,139,250,.4)', padding: '16px 18px', opacity: m, transform: `translateY(${(1 - m) * 24}px)` }}>
          <div style={{ fontSize: 15, color: C.gold, fontWeight: 700 }}>Zikzak283 · автоматически</div>
          <div style={{ fontSize: 18, marginTop: 6 }}>Спасибо за покупку! Ваш ключ:</div>
          <div style={{ fontSize: 16, marginTop: 10, fontFamily: 'monospace', background: 'rgba(0,0,0,.35)', padding: '10px 12px', borderRadius: 10, wordBreak: 'break-all', boxShadow: f > 120 ? `0 0 0 3px ${C.gold}` : undefined }}>HSRO-AgMAhgQOVDIxSVO2T0F3af08yjJ8GE2aQ4e2M1F…</div>
          <div style={{ fontSize: 15, color: C.dim, marginTop: 10 }}>Скопируйте ключ и вставьте в программу</div>
        </div>
        {f > 128 ? <div style={{ position: 'absolute', left: 330, top: 104, fontSize: 16, fontWeight: 700, background: C.green, color: '#062', padding: '6px 12px', borderRadius: 10, opacity: interpolate(f, [128, 136], [0, 1], clamp) }}>Скопировано</div> : null}
      </div>
      <Cursor path={[[0, 1000, 600], [36, 420, 395], [60, 420, 395], [112, 980, 245], [180, 980, 245]]} clicks={[44, 122]} />
      <Caption step="Шаг 2" title="Купите ключ на FunPay" subs={[[0, 'Продавец Zikzak283 · 7, 14, 30 дней или навсегда'], [76, 'Ключ приходит в чат сразу после оплаты — автоматически'], [126, 'Срок считается с момента активации, а не покупки']]} />
    </AbsoluteFill>
  );
};

// 4. Активация
const Activate: React.FC = () => {
  const k = 1040 / 1180, X = 120, Y = 40;
  const s = (x: number, y: number): [number, number] => [X + x * k, Y + y * k];
  const [kx, ky] = s(700, 158), [bx, by] = s(329, 234);
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={box}>
      <Bg />
      <Shot src="lic.jpg" nw={1180} nh={440} x={X} y={Y} w={1040} z0={1} z1={1}>
        <Hi x={265} y={116} w={876} h={85} from={16} to={64} />
        <Hi x={265} y={214} w={128} h={40} from={62} to={150} />
      </Shot>
      {f > 30 && f < 62 ? <div style={{ position: 'absolute', left: kx + 30, top: ky + 20, fontSize: 18, fontWeight: 800, background: '#fff', color: '#2a1760', padding: '4px 10px', borderRadius: 8, opacity: interpolate(f, [30, 36], [0, 1], clamp) }}>Ctrl + V</div> : null}
      <Toast from={84} text="✓ Программа активирована" x={640} y={430} />
      <Cursor path={[[0, 1000, 520], [22, kx, ky], [44, kx, ky], [70, bx, by], [150, bx, by]]} clicks={[26, 76]} />
      <Caption step="Шаг 3" title="Активируйте программу" subs={[[0, 'Лаунчер → «Активация» → вставьте ключ'], [62, 'Нажмите «Активировать» — и всё готово']]} />
    </AbsoluteFill>
  );
};

// 5. Играть
const Play: React.FC = () => {
  const k = 860 / 1080, X = 210, Y = 26;
  const px = X + 330 * k, py = Y + 293 * k;
  return (
    <AbsoluteFill style={box}>
      <Bg />
      <Shot src="home.jpg" nw={1080} nh={640} x={X} y={Y} w={860} z0={1} z1={1}>
        <Hi x={243} y={266} w={175} h={54} from={20} r={16} />
      </Shot>
      <Cursor path={[[0, 1000, 560], [30, px, py], [130, px, py]]} clicks={[40]} />
      <Caption step="Шаг 4" title="Нажмите «Играть»" subs={[[0, 'Игра и карта-оверлей запустятся вместе'], [62, 'В игре выберите режим экрана «Оконный» или «Без рамки»']]} />
    </AbsoluteFill>
  );
};

// 6. Оверлей поверх игры
const Overlay: React.FC = () => {
  const f = useCurrentFrame();
  const keyA = interpolate(f, [70, 76, 96, 104], [0, 1, 1, 0], clamp);
  const press = f >= 82 && f < 88;
  return (
    <AbsoluteFill style={box}>
      <Bg img="game.jpg" dark={0.12} />
      <Shot src="route.png" nw={760} nh={900} x={856} y={28} w={380} z0={1} z1={1} radius={8} />
      <div style={{ position: 'absolute', left: 560, top: 300, width: 64, height: 64, borderRadius: 12, background: press ? '#e5dcff' : '#fff', color: '#1a1033', fontSize: 34, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: keyA, transform: `translateY(${press ? 4 : 0}px)`, boxShadow: press ? '0 1px 0 #999' : '0 5px 0 #999, 0 10px 30px rgba(0,0,0,.5)', fontFamily: FONT }}>F</div>
      <Toast from={90} text="✓ Собрано: Обычный сундук" x={1046} y={492} />
      <Caption title="Карта поверх игры" subs={[[0, 'Сама едет за персонажем — смотрит на мини-карту игры'], [70, 'Открыли сундук клавишей F — он отметится сам']]} />
    </AbsoluteFill>
  );
};

// 7. Маршрут с телепортами
const Route: React.FC = () => (
  <AbsoluteFill style={box}>
    <Bg />
    <Shot src="route.png" nw={760} nh={900} x={420} y={18} w={440} z0={1} z1={1.7} ox={45} oy={29} zFrom={40} dur={130}>
      <Hi x={318} y={252} w={54} h={22} from={70} r={8} />
    </Shot>
    <Caption title="Маршрут по всем сундукам" subs={[[0, 'Путь по номерам через все несобранные сундуки'], [56, 'Если быстрее телепортом — на карте появится «ТП» у нужного якоря']]} />
  </AbsoluteFill>
);

// 8. Что осталось собрать
const Left: React.FC = () => (
  <AbsoluteFill style={box}>
    <Bg />
    <Shot src="left.png" nw={760} nh={900} x={420} y={18} w={440} z0={1} z1={1.35} ox={80} oy={30} zFrom={20} dur={110}>
      <Hi x={392} y={222} w={350} h={58} from={60} r={8} />
    </Shot>
    <Caption title="«Что осталось собрать»" subs={[[0, 'Все несобранные сундуки локации — по этажам'], [56, 'С фото и подсказками игроков. Нажмите — карта покажет место']]} />
  </AbsoluteFill>
);

// 9. Мини-окно
const Mini: React.FC = () => {
  const a = useIn(10, 14);
  return (
    <AbsoluteFill style={box}>
      <Bg img="game.jpg" dark={0.05} />
      <div style={{ position: 'absolute', left: 1280 - 24 - 330, top: 24, transform: `translateX(${(1 - a) * 380}px)` }}>
        <Shot src="mini.png" nw={360} nh={250} x={0} y={0} w={330} z0={1} z1={1} radius={10} />
      </div>
      <Caption title="Мини-окно в углу" subs={[[0, 'Маленькая карта, которая не мешает играть'], [56, 'Меню ⋯ → «Мини-окно в углу экрана». Вернуть — кнопка вверху окна']]} />
    </AbsoluteFill>
  );
};

// 10. Ещё в лаунчере
const TILES: Array<[string, string, string]> = [['warps.jpg', 'Прыжки', 'история круток и гарант'], ['plan.jpg', 'Прокачка', 'сколько нужно материалов'], ['today.jpg', 'Сегодня', 'сброс дня, энергия, промокоды']];
const More: React.FC = () => {
  return (
    <AbsoluteFill style={box}>
      <Bg />
      {TILES.map((t, i) => <Tile key={i} i={i} t={t} />)}
      <Caption title="А ещё в лаунчере" subs={[[0, 'Прыжки, Прокачка и «Сегодня» — всё в одном окне'], [92, 'Прогресс можно синхронизировать между ПК — «Настройки»']]} />
    </AbsoluteFill>
  );
};
const Tile: React.FC<{ i: number; t: [string, string, string] }> = ({ i, t }) => {
  const a = useIn(i * 14);
  const x = 50 + i * 400;
  return (
    <>
      <Shot src={t[0]} nw={1080} nh={640} x={x} y={90} w={380} delay={i * 14} z0={1} z1={1.05} dur={180} />
      <div style={{ position: 'absolute', left: x, top: 330, width: 380, textAlign: 'center', opacity: a }}>
        <div style={{ fontSize: 28, fontWeight: 800 }}>{t[1]}</div>
        <div style={{ fontSize: 19, color: C.dim, marginTop: 2 }}>{t[2]}</div>
      </div>
    </>
  );
};

// 11. Финал
const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const a = useIn(0, 12), b = useIn(12), c = useIn(28);
  const out = interpolate(f, [128, 150], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ ...box, alignItems: 'center', justifyContent: 'center', opacity: out }}>
      <Bg />
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
        <Img src={staticFile('icon.png')} style={{ width: 100, height: 100, transform: `scale(${a})` }} />
        <div style={{ fontSize: 54, fontWeight: 800, opacity: b }}>Ключ — на FunPay</div>
        <div style={{ fontSize: 34, fontWeight: 800, color: C.gold, opacity: b }}>продавец Zikzak283</div>
        <div style={{ display: 'flex', gap: 12, marginTop: 14, opacity: c, transform: `translateY(${(1 - c) * 16}px)` }}>
          {PLANS.map((p, i) => <div key={i} style={{ fontSize: 22, fontWeight: 700, padding: '10px 18px', borderRadius: 14, background: i === 3 ? 'rgba(245,196,81,.18)' : 'rgba(255,255,255,.07)', border: `2px solid ${i === 3 ? C.gold : 'rgba(255,255,255,.15)'}` }}>{p[0]} — {p[1]}</div>)}
        </div>
        <div style={{ fontSize: 22, color: C.dim, marginTop: 18, opacity: c }}>Вопросы и помощь — пишите в чат FunPay</div>
      </div>
    </AbsoluteFill>
  );
};

const SCENES: Array<[React.FC, number]> = [[Title, 90], [Install, 240], [Buy, 180], [Activate, 150], [Play, 130], [Overlay, 180], [Route, 150], [Left, 150], [Mini, 130], [More, 180], [Outro, 150]];
export const TOTAL = SCENES.reduce((s, x) => s + x[1], 0) - T * (SCENES.length - 1);

export const Guide: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg1 }}>
    <TransitionSeries>
      {SCENES.map(([S, d], i) => (
        <React.Fragment key={i}>
          {i > 0 ? <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} /> : null}
          <TransitionSeries.Sequence durationInFrames={d}><S /></TransitionSeries.Sequence>
        </React.Fragment>
      ))}
    </TransitionSeries>
  </AbsoluteFill>
);
