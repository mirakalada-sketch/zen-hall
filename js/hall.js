/**
 * HallView — Renders the wooden-beam & white-veil forest meditation hall
 * with 1 central teacher cushion + 8 curved co-meditator cushions and multi-hall auto-overflow.
 */

const TEACHER_QUOTES = {
  morning: [
    '晨雾初散，轻坐蒲团，听松风拂过眉梢，不迎不拒。',
    '新的一日尚未喧嚣，先与自己的呼吸安坐片刻。'
  ],
  afternoon: [
    '午后尘念易起，沉肩松腹，让溪水声洗净心头微澜。',
    '不必刻意空掉念头，只如林间树影，看着它来，看着它去。'
  ],
  evening: [
    '暮色入林，放下白日奔波，将重心完全交托给身下大地。',
    '微风拂动白纱，此刻无需扮演任何角色，只需安住呼吸。'
  ],
  night: [
    '山林夜静，钵声悠长，让每一次缓呼带走神经深处的疲惫。',
    '万物归寂，一念澄明，今夜在林间安然栖息。'
  ]
};

// Curved sanctuary coordinates for 8 cushions around the central instructor (percentage x, y)
const SEAT_POSITIONS = [
  // Inner arc (4 seats closer to the instructor)
  { seatNo: 1, x: 20, y: 40, phase: '0s' },
  { seatNo: 2, x: 40, y: 48, phase: '1.4s' },
  { seatNo: 3, x: 60, y: 48, phase: '2.9s' },
  { seatNo: 4, x: 80, y: 40, phase: '4.1s' },
  // Outer arc (4 seats framing the sanctuary)
  { seatNo: 5, x: 15, y: 74, phase: '0.8s' },
  { seatNo: 6, x: 38, y: 82, phase: '2.3s' },
  { seatNo: 7, x: 62, y: 82, phase: '3.6s' },
  { seatNo: 8, x: 85, y: 74, phase: '5.0s' }
];

export function getTimeOfDayGreeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return { period: '晨修', quote: TEACHER_QUOTES.morning[h % 2] };
  if (h >= 11 && h < 17) return { period: '午禅', quote: TEACHER_QUOTES.afternoon[h % 2] };
  if (h >= 17 && h < 21) return { period: '暮坐', quote: TEACHER_QUOTES.evening[h % 2] };
  return { period: '夜寂', quote: TEACHER_QUOTES.night[h % 2] };
}

export class HallController {
  constructor(elements, callbacks) {
    this.el = elements;
    this.cb = callbacks;
    this.state = null;
  }

  render(state) {
    this.state = state;
    this._renderHeader(state);
    this._renderHallTabs(state);
    this._renderCushions(state);
    this._renderActionBar(state);
  }

  _renderHeader(state) {
    const { period, quote } = getTimeOfDayGreeting();
    if (this.el.teacherQuote) {
      this.el.teacherQuote.textContent = quote;
    }
    if (this.el.periodTag) {
      this.el.periodTag.textContent = period;
    }
    if (this.el.syncBadge) {
      if (state.connectionMode === 'realtime') {
        this.el.syncBadge.innerHTML = `<span class="live-dot live"></span> 云端实时共修 · 全山 ${state.totalOnline} 人`;
      } else {
        this.el.syncBadge.innerHTML = `<span class="live-dot local"></span> 静谧离线模式 · 同修相伴`;
      }
    }
  }

  _renderHallTabs(state) {
    const container = this.el.hallTabs;
    if (!container) return;

    container.innerHTML = '';
    state.halls.forEach((hall) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = hall.id === state.activeHallId;
      btn.className = `hall-pill${isActive ? ' active' : ''}${hall.isFull ? ' full' : ''}`;
      btn.innerHTML = `
        <span>${hall.name}</span>
        <span class="hall-count">${hall.occupiedCount}/${hall.capacity}${hall.isFull ? ' 满' : ''}</span>
      `;
      btn.addEventListener('click', () => this.cb.onSwitchHall(hall.id));
      container.appendChild(btn);
    });
  }

  _renderCushions(state) {
    const stage = this.el.cushionStage;
    if (!stage) return;

    // Remove old cushion nodes while keeping the central instructor node intact
    stage.querySelectorAll('.cushion-seat').forEach((n) => n.remove());

    const activeHall = state.halls.find((h) => h.id === state.activeHallId);

    SEAT_POSITIONS.forEach((pos) => {
      const seatData = state.seats.find((s) => s.seatNo === pos.seatNo) || { seatNo: pos.seatNo, occupant: null };
      const occ = seatData.occupant;
      const isSelf = occ && occ.clientId === state.identity.clientId;
      const isOccupied = Boolean(occ) && !isSelf;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cushion-seat ${isSelf ? 'is-self' : isOccupied ? 'is-occupied' : 'is-empty'}`;
      btn.style.left = `${pos.x}%`;
      btn.style.top = `${pos.y}%`;
      btn.style.setProperty('--breath-delay', pos.phase);
      btn.setAttribute(
        'aria-label',
        isSelf
          ? `${pos.seatNo}号蒲团，你的席位`
          : isOccupied
            ? `${pos.seatNo}号蒲团，同修 ${occ.alias} ${occ.mode}`
            : `${pos.seatNo}号空蒲团，点击落座`
      );

      btn.innerHTML = `
        <span class="cushion-halo"></span>
        <span class="cushion-pad">
          ${
            isSelf || isOccupied
              ? `<svg class="meditator-icon" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                   <circle cx="18" cy="11.5" r="3.4" fill="currentColor" opacity="0.92"/>
                   <path d="M11 23.5C11.6 18.8 14.3 16.5 18 16.5C21.7 16.5 24.4 18.8 25 23.5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" opacity="0.88"/>
                   <path d="M8.5 25.5C12.2 27.2 23.8 27.2 27.5 25.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity="0.55"/>
                 </svg>`
              : `<span class="seat-num">${pos.seatNo}</span>`
          }
        </span>
        <span class="cushion-label">${isSelf ? `${occ.alias} (己)` : isOccupied ? occ.alias : '空蒲团'}</span>
      `;

      btn.addEventListener('click', () => {
        if (isOccupied) {
          this.cb.onToast(`${occ.alias} 正在 ${pos.seatNo} 号蒲团${occ.mode}，请轻触其他空蒲团`);
          return;
        }
        if (isSelf) {
          this.cb.onQuickEnterPractice();
          return;
        }
        this.cb.onSelectSeat(state.activeHallId, pos.seatNo);
      });

      stage.appendChild(btn);
    });

    // Overflow banner when viewing a full hall and not seated inside it
    if (this.el.overflowNotice) {
      const seatedHere = state.mySeat && state.mySeat.hallId === state.activeHallId;
      if (activeHall && activeHall.isFull && !seatedHere && state.recommendedHallId !== activeHall.id) {
        const rec = state.halls.find((h) => h.id === state.recommendedHallId);
        this.el.overflowNotice.hidden = false;
        this.el.overflowNotice.innerHTML = `
          <span>${activeHall.name}已满（${activeHall.capacity}/${activeHall.capacity}）</span>
          <button type="button" class="link-btn" id="jump-rec-hall">移步 ${rec ? rec.name : '空堂'} →</button>
        `;
        const jumpBtn = this.el.overflowNotice.querySelector('#jump-rec-hall');
        if (jumpBtn) {
          jumpBtn.addEventListener('click', () => this.cb.onSwitchHall(state.recommendedHallId));
        }
      } else {
        this.el.overflowNotice.hidden = true;
      }
    }
  }

  _renderActionBar(state) {
    if (!this.el.seatStatusText || !this.el.enterActions) return;
    if (state.mySeat) {
      const seatedHall = state.halls.find((h) => h.id === state.mySeat.hallId);
      const hallName = seatedHall ? seatedHall.name : '禅修堂';
      this.el.seatStatusText.innerHTML = `已安坐于 <strong>${hallName} · ${state.mySeat.seatNo}号蒲团</strong>`;
      this.el.enterActions.hidden = false;
      if (this.el.leaveSeatBtn) this.el.leaveSeatBtn.hidden = false;
    } else {
      this.el.seatStatusText.textContent = '轻触上方任一空蒲团落座，开启山林静修';
      this.el.enterActions.hidden = true;
      if (this.el.leaveSeatBtn) this.el.leaveSeatBtn.hidden = true;
    }
  }
}
