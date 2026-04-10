// ResqBand Live Dashboard - Complete & Functional

class ResqBandDashboard {
  constructor() {
    this.ws = null;
    this.sessionId = 'demo-session';
    this.isConnected = false;
    this.demoInterval = null;
    this.history = [];
    this.trendChart = null;
    this.bpmGaugeCtx = null;

    this.initElements();
    this.initCharts();
    this.bindEvents();
  }

  initElements() {
    this.statusEl = document.getElementById('status');
    this.connectBtn = document.getElementById('connect-btn');
    this.demoBtn = document.getElementById('demo-btn');
    this.tableBody = document.getElementById('table-body');
    this.alertBanner = document.getElementById('alert-banner');
  }

  initCharts() {
    // Safety Score Trend Chart
    const trendCtx = document.getElementById('trend-chart').getContext('2d');
    this.trendChart = new Chart(trendCtx, {
      type: 'line',
      data: { labels: [], datasets: [{ label: 'Safety Score', data: [], borderColor: '#4ecdc4', backgroundColor: 'rgba(78,205,196,0.1)', tension: 0.4, fill: true }] },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 100 } } }
    });

// BPM Gauge
    const gaugeCanvas = document.getElementById('bpm-gauge');
    this.bpmGaugeCtx = gaugeCanvas.getContext('2d');
    gaugeCanvas.width = 300;
    gaugeCanvas.height = 300;

    // Safety Score Meter
    const scoreCanvas = document.getElementById('score-meter');
    this.scoreMeterCtx = scoreCanvas.getContext('2d');
    scoreCanvas.width = 300;
    scoreCanvas.height = 300;
    this.scoreValueEl = document.getElementById('score-value');
    this.scoreLabelEl = document.getElementById('score-label');
  }

  bindEvents() {
    this.connectBtn.addEventListener('click', () => this.toggleConnect());
    this.demoBtn.addEventListener('click', () => this.toggleDemo());
  }

  toggleConnect() {
    if (this.isConnected) {
      this.disconnect();
    } else {
      this.connect();
    }
  }

  connect() {
    const wsUrl = `ws://localhost:8000/ws/${this.sessionId}`;
    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      this.isConnected = true;
      this.connectBtn.textContent = 'Disconnect';
      this.connectBtn.classList.add('connected');
      this.statusEl.textContent = `Status: Connected to ${this.sessionId}`;
      this.demoBtn.disabled = false;
    };

    this.ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'telemetry') {
        this.updateDashboard(data.data);
      }
    };

    this.ws.onclose = () => this.disconnect();
    this.ws.onerror = () => {
      alert('Connection failed. Ensure backend is running on port 8000.');
      this.disconnect();
    };
  }

  disconnect() {
    if (this.ws) this.ws.close();
    if (this.demoInterval) clearInterval(this.demoInterval);
    this.isConnected = false;
    this.connectBtn.textContent = 'Connect';
    this.connectBtn.classList.remove('connected');
    this.statusEl.textContent = 'Status: Disconnected';
    this.demoBtn.disabled = true;
    this.demoBtn.textContent = 'Demo Stream';
    this.hideAlert();
  }

  toggleDemo() {
    if (this.demoInterval) {
      clearInterval(this.demoInterval);
      this.demoInterval = null;
      this.demoBtn.textContent = 'Demo Stream';
    } else if (this.isConnected) {
      this.startDemo();
    }
  }

  startDemo() {
    this.demoBtn.textContent = 'Stop Demo';
    let phase = 0; // 0:normal, 1:unstable, 2:fall+critical, 3:recovery
    let time = 0;

    this.demoInterval = setInterval(() => {
      time += 1;
      let packet = { session_id: this.sessionId, timestamp: Date.now() / 1000 };

      if (phase === 0) { // Normal - High score
        packet.bpm = 72 + (Math.random() - 0.5) * 8;
        packet.spo2 = 98 + (Math.random() - 0.5) * 2;
        packet.motion_label = 'Stable';
        if (time > 10) phase = 1;
      } else if (phase === 1) { // Unstable - Medium score
        packet.bpm = 85 + (Math.random() - 0.5) * 10;
        packet.spo2 = 94 + (Math.random() - 0.5) * 3;
        packet.motion_label = 'Unstable';
        if (time > 20) phase = 2;
      } else if (phase === 2) { // EMERGENCY - Low score
        packet.bpm = 45 + Math.random() * 20;
        packet.spo2 = 80 + Math.random() * 8;
        packet.motion_label = 'Fall Detected';
        if (time > 30) phase = 3;
      } else { // Recovery - Rising score
        packet.bpm = 68 + (Math.random() - 0.5) * 6;
        packet.spo2 = 97 + (Math.random() - 0.5);
        packet.motion_label = 'Recovering';
        if (time > 45) { time = 0; phase = 0; } // Loop
      }

      // Client-side score preview for live feel (backend will compute real)
      packet.live_score = phase === 0 ? 95 : phase === 1 ? 75 : phase === 2 ? 35 : 85;

      // Send to backend
      fetch('http://localhost:8000/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(packet)
      });
    }, 800); // Faster for live feel
  }

  updateDashboard(data) {
    // Smooth score interpolation for live feel
    const targetScore = data.safety_score;
    this.currentScore = this.currentScore || targetScore;
    this.currentScore += (targetScore - this.currentScore) * 0.3; // Smooth transition

    this.history.push({...data, safety_score: this.currentScore});
    if (this.history.length > 50) this.history.shift();

    // Update table (latest)
    this.updateTable({...data, safety_score: Math.round(this.currentScore)});

    // Update trend chart
    this.trendChart.data.labels = this.history.map((_, i) => i);
    this.trendChart.data.datasets[0].data = this.history.map(d => d.safety_score);
    this.trendChart.update('none');

    // Update gauges with smoothed score
    this.drawBpmGauge(data.packet.bpm);
    this.drawSafetyScoreMeter(this.currentScore, data.risk_level);

    // Update alert
    this.updateAlert(data.alert_state, data.risk_level);
  }

  updateTable(data) {
    const row = `
      <tr>
        <td>${new Date(data.packet.timestamp * 1000).toLocaleTimeString()}</td>
        <td>${data.packet.bpm.toFixed(1)}</td>
        <td>${data.packet.spo2.toFixed(1)}%</td>
        <td>${data.motion_label}</td>
        <td>${data.safety_score.toFixed(1)}</td>
        <td class="status-${data.risk_level.toLowerCase()}">${data.risk_level}</td>
        <td><span class="alert-badge badge-${data.alert_state.toLowerCase().replace('_', '-')}">${data.alert_state}</span></td>
        <td>${!data.stale_data_override ? '✓' : '⚠'}</td>
      </tr>
    `;
    this.tableBody.innerHTML = row + this.tableBody.innerHTML.slice(0, 1000); // Limit size
  }

  drawBpmGauge(bpm) {
    const ctx = this.bpmGaugeCtx;
    const cw = 150, ch = 150, r = 120;
    ctx.clearRect(0, 0, 300, 300);

    // Gauge background
    ctx.beginPath();
    ctx.arc(cw, ch, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.lineWidth = 20;
    ctx.strokeStyle = '#333';
    ctx.stroke();

    // Fill arc
    const angle = (bpm / 160) * Math.PI * 1.5 - Math.PI * 0.25;
    ctx.beginPath();
    ctx.arc(cw, ch, r, Math.PI * 0.75, angle + Math.PI * 0.75);
    const color = bpm > 100 ? '#ff4757' : bpm < 60 ? '#feca57' : '#4ecdc4';
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Center text
    ctx.fillStyle = '#e0e0e0';
    ctx.font = 'bold 48px Segoe UI';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bpm.toFixed(0), cw, ch);
    ctx.font = '24px Segoe UI';
    ctx.fillText('BPM', cw, ch + 30);
  }

  drawSafetyScoreMeter(score, riskLevel) {
    const ctx = this.scoreMeterCtx;
    const cw = 150, ch = 150, r = 120;
    ctx.clearRect(0, 0, 300, 300);

    // Background arc with gradient
    const bgGradient = ctx.createLinearGradient(0, 0, 300, 300);
    bgGradient.addColorStop(0, '#222');
    bgGradient.addColorStop(1, '#111');
    ctx.beginPath();
    ctx.arc(cw, ch, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.lineWidth = 28;
    ctx.strokeStyle = bgGradient;
    ctx.stroke();

    // Live score fill arc with shimmer
    const angle = (score / 100) * Math.PI * 1.5 - Math.PI * 0.25;
    ctx.beginPath();
    ctx.arc(cw, ch, r, Math.PI * 0.75, angle + Math.PI * 0.75);
    const colors = {
      low: '#4ecdc4',
      medium: '#feca57',
      high: '#ff9f43',
      critical: '#ff4757'
    };
    const color = colors[riskLevel.toLowerCase()] || '#4ecdc4';
    const fillGradient = ctx.createLinearGradient(cw - r, ch, cw + r, ch);
    fillGradient.addColorStop(0, color);
    fillGradient.addColorStop(0.5, `${color}cc`);
    fillGradient.addColorStop(1, color);
    ctx.strokeStyle = fillGradient;
    ctx.lineCap = 'round';
    ctx.lineWidth = 28;
    ctx.stroke();

    // Mini sparkline (last 10 scores) for live trend
    if (this.history.length >= 10) {
      ctx.save();
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.strokeStyle = `${color}80`;
      ctx.beginPath();
      const recent = this.history.slice(-10).map(d => d.safety_score);
      const sparkHeight = 40;
      const minS = Math.min(...recent), maxS = Math.max(...recent);
      for (let i = 0; i < recent.length - 1; i++) {
        const x1 = cw - 60 + (i / 9) * 120;
        const y1 = ch + 50 + (1 - (recent[i] - minS) / (maxS - minS || 1)) * sparkHeight;
        const x2 = cw - 60 + ((i + 1) / 9) * 120;
        const y2 = ch + 50 + (1 - (recent[i+1] - minS) / (maxS - minS || 1)) * sparkHeight;
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Risk label on canvas (smaller, better positioned)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = 'bold 20px Segoe UI';
    ctx.fillText(riskLevel.toUpperCase(), cw, ch + 75);

    // Update DOM overlay exclusively for score
    this.scoreValueEl.textContent = `${Math.round(score)}%`;
    this.scoreValueEl.style.color = color;
    this.scoreValueEl.style.textShadow = `0 0 20px ${color}`;
    this.scoreLabelEl.textContent = `${riskLevel.toUpperCase()} RISK`;
    this.scoreLabelEl.style.color = color;
    this.scoreLabelEl.style.textTransform = 'uppercase';
  }

  updateAlert(state, risk) {
    const banner = this.alertBanner;
    if (state === 'NORMAL') return; // No NORMAL alert banner

    banner.className = `alert-banner alert-${state.toLowerCase().replace('_', '-')}`;
    banner.textContent = `${state} ALERT - Risk: ${risk}`;
    banner.style.display = 'block';
  }

  hideAlert() {
    this.alertBanner.style.display = 'none';
  }
}

// Initialize when DOM loaded
document.addEventListener('DOMContentLoaded', () => {
  new ResqBandDashboard();
});

