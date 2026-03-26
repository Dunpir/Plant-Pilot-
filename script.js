// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyAXYwvw4yfBuKlGWFoxlzMTuSZhcBvmXWE",
  authDomain: "smart-irrigation-system-f1a43.firebaseapp.com",
  projectId: "smart-irrigation-system-f1a43",
  storageBucket: "smart-irrigation-system-f1a43.firebasestorage.app",
  messagingSenderId: "304687490129",
  appId: "1:304687490129:web:c63814c6e06bbce9420470",
  measurementId: "G-KG7PJCF9N6"
};

// Initialize Firebase
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();

// --- SETTINGS & DEFAULTS ---
const CITY = "Chennai";
const PUMP_FLOW_RATE = 5.0; // Liters per minute
const FETCH_TIMEOUT_MS = 3000;

// Default Zones
const DEFAULT_ZONES = [
    { id: 'zone1', name: 'Front Yard', ip: 'http://10.213.45.183' },
    { id: 'zone2', name: 'Greenhouse', ip: 'http://10.213.45.184' }
];

// State Management
let zones = JSON.parse(localStorage.getItem('zones')) || DEFAULT_ZONES;
let currentZoneId = localStorage.getItem('currentZoneId') || zones[0].id;
let zonesData = {};
let pollInterval, weatherInterval;
let currentMoistureValue = 0, currentTankLevel = 0;
let isAutoMode = localStorage.getItem('isAutoMode') === 'true';
let rainProbability = 0;
let customThresholds = JSON.parse(localStorage.getItem('customThresholds') || '{}');
let waterRate = parseFloat(localStorage.getItem('waterRate') || '0.05');
let usageStats = JSON.parse(localStorage.getItem('usageStats') || '{}');
let moistureChart, tempChart, moistureGauge;
let lastPumpStatus = {};
let activeSchedules = JSON.parse(localStorage.getItem('activeSchedules') || '[]');

// Advanced Features State
let isAdvancedMode = localStorage.getItem('isAdvancedMode') === 'true';
let monthlyBudget = parseFloat(localStorage.getItem('monthlyBudget') || '0');
let pumpStartTime = null;
let customCropProfiles = JSON.parse(localStorage.getItem('customCropProfiles') || '[]');

const moistureCrops = {
  "Rice": { min: 70, max: 90 }, "Banana": { min: 65, max: 80 }, "Sugarcane": { min: 60, max: 75 },
  "Cotton": { min: 45, max: 60 }, "Groundnut": { min: 40, max: 55 }, "Coconut": { min: 55, max: 70 },
  "Tomato": { min: 50, max: 65 }, "Chilli": { min: 45, max: 60 }, "Turmeric": { min: 60, max: 80 },
  "Ginger": { min: 60, max: 80 }, "Papaya": { min: 60, max: 70 }, "Mango": { min: 40, max: 60 },
  "Brinjal": { min: 50, max: 65 }, "Cabbage": { min: 60, max: 75 }, "Cauliflower": { min: 60, max: 75 },
  "Carrot": { min: 55, max: 70 }, "Potato": { min: 60, max: 70 }, "Wheat": { min: 45, max: 60 },
  "Millet": { min: 40, max: 55 }, "Ragi": { min: 40, max: 55 }, "Barley": { min: 45, max: 60 },
  "Peas": { min: 55, max: 70 }, "Beans": { min: 50, max: 65 }
};

// --- CORE APP INITIALIZATION ---
auth.onAuthStateChanged(async (user) => {
    document.getElementById('loading-overlay').classList.add('hidden');
    if (user) {
        document.getElementById('auth-container').classList.add('hidden');
        document.getElementById('dashboard-screen').classList.remove('hidden');
        if(document.getElementById('profile-email')) document.getElementById('profile-email').innerText = user.email;
        if(document.getElementById('profile-name')) document.getElementById('profile-name').innerText = user.displayName || "User";
        if(document.getElementById('water-rate-input')) document.getElementById('water-rate-input').value = waterRate;
        if(document.getElementById('monthly-budget-input')) document.getElementById('monthly-budget-input').value = monthlyBudget;
        if(document.getElementById('advanced-features-toggle')) document.getElementById('advanced-features-toggle').checked = isAdvancedMode;

        initializeApp();
    } else {
        document.getElementById('dashboard-screen').classList.add('hidden');
        document.getElementById('auth-container').classList.remove('hidden');
        stopSystem();
    }
});

function initializeApp() {
    createParticles();
    applySavedTheme();
    renderZoneSelector();
    renderZonesMgmt();
    updateModeUI();
    initCharts();
    loadSchedule();
    updateUsageUI();
    loadHistory();
    loadDiaryEntries();
    updateAdvancedUI();
    renderCustomCropsList();
    populateCropSelectors();

    startSystem();
}

function createParticles() {
    const container = document.createElement('div');
    container.id = 'bg-particles';
    document.body.prepend(container);
    for (let i = 0; i < 20; i++) {
        const p = document.createElement('div');
        p.className = 'particle';
        const size = Math.random() * 15 + 5;
        p.style.width = size + 'px';
        p.style.height = size + 'px';
        p.style.left = Math.random() * 100 + 'vw';
        p.style.animationDuration = (Math.random() * 10 + 10) + 's';
        p.style.animationDelay = (Math.random() * 5) + 's';
        container.appendChild(p);
    }
}

function applySavedTheme() {
    const theme = localStorage.getItem('theme') || 'light';
    document.body.className = theme + '-theme';
}

// --- AUTH LOGIC ---
document.getElementById('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const pass = document.getElementById('login-password').value;
    try {
        await auth.signInWithEmailAndPassword(email, pass);
    } catch (err) { alert(err.message); }
};

document.getElementById('register-form').onsubmit = async (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const pass = document.getElementById('reg-password').value;
    try {
        const cred = await auth.createUserWithEmailAndPassword(email, pass);
        await cred.user.updateProfile({ displayName: name });
        location.reload();
    } catch (err) { alert(err.message); }
};

document.getElementById('to-register').onclick = (e) => {
    e.preventDefault();
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('register-screen').classList.remove('hidden');
};

document.getElementById('to-login').onclick = (e) => {
    e.preventDefault();
    document.getElementById('register-screen').classList.add('hidden');
    document.getElementById('login-screen').classList.remove('hidden');
};

document.getElementById('logout-btn').onclick = () => {
    auth.signOut();
};

// --- CHARTS ---
function initCharts() {
    const moistureCanvas = document.getElementById('moistureChart');
    const tempCanvas = document.getElementById('tempChart');
    const gaugeCanvas = document.getElementById('moistureDoughnutChart');

    if (!moistureCanvas || !tempCanvas || !gaugeCanvas) return;

    const ctxMoisture = moistureCanvas.getContext('2d');
    const ctxTemp = tempCanvas.getContext('2d');
    const ctxGauge = gaugeCanvas.getContext('2d');

    if (moistureChart) moistureChart.destroy();
    if (tempChart) tempChart.destroy();
    if (moistureGauge) moistureGauge.destroy();

    const commonOptions = {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
            y: {
                beginAtZero: true,
                grid: { color: 'rgba(0,0,0,0.05)' },
                title: { display: true, text: 'Value', font: { size: 12, weight: '600' } }
            },
            x: {
                grid: { display: false },
                title: { display: true, text: 'Time', font: { size: 12, weight: '600' } }
            }
        },
        plugins: { legend: { display: false } },
        animation: { duration: 800, easing: 'easeOutQuart' }
    };

    moistureChart = new Chart(ctxMoisture, {
        type: 'line',
        data: { labels: [], datasets: [{ label: 'Moisture %', data: [], borderColor: '#1976d2', tension: 0.4, fill: true, backgroundColor: 'rgba(25, 118, 210, 0.1)' }] },
        options: commonOptions
    });

    tempChart = new Chart(ctxTemp, {
        type: 'line',
        data: { labels: [], datasets: [{ label: 'Temp °C', data: [], borderColor: '#e64a19', tension: 0.4, fill: true, backgroundColor: 'rgba(230, 74, 25, 0.1)' }] },
        options: commonOptions
    });

    moistureGauge = new Chart(ctxGauge, {
        type: 'doughnut',
        data: {
            labels: ['Moisture', 'Remaining'],
            datasets: [{
                data: [0, 100],
                backgroundColor: ['#1976d2', '#e0e0e0'],
                borderWidth: 0,
                circumference: 180,
                rotation: 270
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '80%',
            plugins: {
                legend: { display: false },
                tooltip: { enabled: false }
            },
            animation: { animateRotate: true, duration: 1000 }
        }
    });
}

function updateCharts(moisture, temp) {
    if (!moistureChart || !tempChart || !moistureGauge) return;
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    [moistureChart, tempChart].forEach(chart => {
        if (chart.data.labels.length > 15) {
            chart.data.labels.shift();
            chart.data.datasets[0].data.shift();
        }
        chart.data.labels.push(now);
    });

    moistureChart.data.datasets[0].data.push(moisture);
    tempChart.data.datasets[0].data.push(temp);

    // Update Gauge and Text
    moistureGauge.data.datasets[0].data = [moisture, Math.max(0, 100 - moisture)];
    const gaugeText = document.getElementById('gauge-main-val');
    if (gaugeText) gaugeText.innerText = `${moisture}%`;

    moistureChart.update();
    tempChart.update();
    moistureGauge.update();
}

// --- DIARY FEATURE ---
async function handleAddDiaryEntry() {
    const noteInput = document.getElementById('diary-note-input');
    const photoInput = document.getElementById('diary-photo-input');
    const btn = document.getElementById('add-diary-entry-btn');
    const user = auth.currentUser;

    if (!user) return alert("Error: User session not found.");
    const noteText = noteInput.value.trim();
    if (!noteText) return alert("Please enter a note.");

    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = "Saving...";

    try {
        let photoBase64 = null;
        const file = photoInput.files[0];
        if (file) {
            photoBase64 = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = (e) => reject(e);
                reader.readAsDataURL(file);
            });
        }
        const newEntry = { id: Date.now(), note: noteText, photoURL: photoBase64, timestamp: new Date().toISOString() };
        const key = `diary_entries_${user.uid}`;
        const entries = JSON.parse(localStorage.getItem(key) || '[]');
        entries.unshift(newEntry);
        localStorage.setItem(key, JSON.stringify(entries));
        noteInput.value = ''; photoInput.value = '';
        document.getElementById('file-chosen').innerText = "Attach Photo";
        loadDiaryEntries();
    } catch (err) { alert("Failed to save entry: " + err.message); } finally {
        btn.disabled = false; btn.innerText = originalText;
    }
}

function loadDiaryEntries() {
    const container = document.getElementById('diary-timeline-container');
    const user = auth.currentUser;
    if (!user || !container) return;
    const key = `diary_entries_${user.uid}`;
    const entries = JSON.parse(localStorage.getItem(key) || '[]');
    if (entries.length === 0) {
        container.innerHTML = `<div style="text-align: center; padding: 40px; color: #666;"><i class="fas fa-book-open" style="font-size: 3rem; margin-bottom: 15px; opacity: 0.2;"></i><p>No diary entries found. Add your first note above!</p></div>`;
        return;
    }
    container.innerHTML = '';
    entries.forEach(data => {
        const dateStr = new Date(data.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
        const item = document.createElement('div');
        item.className = 'card diary-timeline-item';
        item.style = "position: relative; border-left: 5px solid #6a1b9a !important; margin-bottom: 20px; padding: 20px;";
        item.innerHTML = `
            <button class="delete-entry-btn" data-id="${data.id}" style="position: absolute; top: 15px; right: 15px; background: none; border: none; color: #999; cursor: pointer;"><i class="fas fa-trash-alt"></i></button>
            <div style="margin-bottom: 10px;"><small style="color: #6a1b9a; font-weight: 700;">${dateStr}</small></div>
            <p style="margin-bottom: 15px; white-space: pre-wrap; color: var(--text-main); line-height: 1.6;">${data.note}</p>
            ${data.photoURL ? `<div style="border-radius: 12px; overflow: hidden; background: #eee;"><img src="${data.photoURL}" style="width: 100%; display: block; max-height: 400px; object-fit: cover;"></div>` : ''}
        `;
        container.appendChild(item);
    });
    container.querySelectorAll('.delete-entry-btn').forEach(btn => {
        btn.onclick = () => {
            if (confirm("Delete this entry forever?")) {
                const idToDelete = parseInt(btn.dataset.id);
                const updatedEntries = entries.filter(e => e.id !== idToDelete);
                localStorage.setItem(key, JSON.stringify(updatedEntries));
                loadDiaryEntries();
            }
        };
    });
}

// --- CORE SYSTEM FUNCTIONS ---
async function fetchZoneData(zone) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const response = await fetch(`${zone.ip}/sensor-data`, { method: 'GET', mode: 'cors', signal: controller.signal });
        clearTimeout(timeoutId);
        if (response.ok) {
            const data = await response.json();

            // Leak Detection Logic
            if (isAdvancedMode && data.pump_status === "ON") {
                if (!pumpStartTime) {
                    pumpStartTime = { time: Date.now(), moisture: data.soil_moisture };
                } else {
                    const runTimeSec = (Date.now() - pumpStartTime.time) / 1000;
                    const moistureGain = data.soil_moisture - pumpStartTime.moisture;
                    if (runTimeSec > 60 && moistureGain < 2) {
                        triggerAlert("warning", "Possible Leak Detected: Pump active for >60s with minimal moisture increase!");
                    }
                }
            } else {
                pumpStartTime = null;
            }

            // Usage and History Logging
            if (data.pump_status === "ON") {
                trackUsage(zone.id, 5000); // 5s interval
            }

            if (lastPumpStatus[zone.id] !== data.pump_status) {
                saveToHistory(zone.name, `Pump turned ${data.pump_status}`, "System Log");
                lastPumpStatus[zone.id] = data.pump_status;
            }

            return { id: zone.id, data: { ...data, online: true } };
        }
    } catch (err) {
        // Silence the error completely
    } finally { clearTimeout(timeoutId); }
    return { id: zone.id, data: { online: false } };
}

async function fetchAllZonesData() {
    // Update "Last updated" timestamp at the start of every poll attempt
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const lastSeenText = document.getElementById('last-seen-text');
    if (lastSeenText) lastSeenText.innerText = `Last updated: ${timeStr}`;

    const results = await Promise.all(zones.map(zone => fetchZoneData(zone)));

    results.forEach(res => {
        zonesData[res.id] = res.data;
        if (res.id === currentZoneId) {
            if (res.data.online) {
                currentMoistureValue = res.data.soil_moisture;
                currentTankLevel = res.data.tank_level;
                updateDashboardUI(res.data);
                updateCharts(res.data.soil_moisture, res.data.temperature);
            }
            setSystemStatus(res.data.online);
        }
    });
    renderUnifiedGrid();
    updateMoistureAdvisor();
    updateUsageUI();
}

function trackUsage(zoneId, durationMs) {
    const today = new Date().toLocaleDateString();
    if (!usageStats[today]) usageStats[today] = {};
    if (!usageStats[today][zoneId]) usageStats[today][zoneId] = 0;
    usageStats[today][zoneId] += durationMs;
    localStorage.setItem('usageStats', JSON.stringify(usageStats));
}

function saveToHistory(zone, action, duration) {
    const history = JSON.parse(localStorage.getItem('irrigationHistory') || '[]');
    const now = new Date();
    const newEntry = { date: now.toLocaleDateString(), time: now.toLocaleTimeString(), action: `${zone}: ${action}`, duration };
    history.unshift(newEntry);
    localStorage.setItem('irrigationHistory', JSON.stringify(history.slice(0, 50)));
    loadHistory();
}

function clearHistory() {
    if (confirm("Clear all irrigation history? This cannot be undone.")) {
        localStorage.removeItem('irrigationHistory');
        loadHistory();
    }
}

function loadHistory() {
    const history = JSON.parse(localStorage.getItem('irrigationHistory') || '[]');
    const tbody = document.getElementById('history-table-body');
    if (!tbody) return;
    if (history.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; padding: 40px; color: #999;">No history.</td></tr>';
        return;
    }
    tbody.innerHTML = history.map(h => `<tr><td>${h.date}</td><td>${h.time}</td><td><span class="action-badge ${h.action.includes('ON') || h.action.includes('Running') ? 'badge-on' : 'badge-off'}">${h.action}</span></td><td>${h.duration}</td></tr>`).join('');
}

function updateUsageUI() {
    const today = new Date().toLocaleDateString();
    const msToday = (usageStats[today] && usageStats[today][currentZoneId]) || 0;
    const litersToday = (msToday / 60000) * PUMP_FLOW_RATE;
    const costToday = litersToday * waterRate;

    if (document.getElementById('usage-val')) document.getElementById('usage-val').innerText = `${litersToday.toFixed(1)} L`;
    if (document.getElementById('cost-val')) document.getElementById('cost-val').innerText = `₹${costToday.toFixed(2)}`;

    if (isAdvancedMode) {
        let totalMonthLiters = 0;
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();

        for (const dateStr in usageStats) {
            const d = new Date(dateStr);
            if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
                for (const zid in usageStats[dateStr]) {
                    totalMonthLiters += (usageStats[dateStr][zid] / 60000) * PUMP_FLOW_RATE;
                }
            }
        }

        const budgetText = document.getElementById('monthly-usage-text');
        const budgetBar = document.getElementById('budget-progress-bar');
        const alertMsg = document.getElementById('budget-alert-msg');

        if (budgetText) budgetText.innerText = `${totalMonthLiters.toFixed(1)} L / ${monthlyBudget} L`;

        if (budgetBar && monthlyBudget > 0) {
            const pct = Math.min((totalMonthLiters / monthlyBudget) * 100, 100);
            budgetBar.style.width = pct + '%';
            budgetBar.style.backgroundColor = pct > 90 ? 'var(--danger)' : (pct > 75 ? 'var(--warning)' : '#4caf50');

            if (pct >= 80 && alertMsg) {
                alertMsg.innerText = "Warning: You have used " + pct.toFixed(0) + "% of your monthly water budget!";
                alertMsg.classList.remove('hidden');
            } else if (alertMsg) {
                alertMsg.classList.add('hidden');
            }
        }
    }
}

function renderUnifiedGrid() {
    const grid = document.getElementById('zones-unified-grid');
    if (!grid) return;
    grid.innerHTML = zones.map(z => {
        const d = zonesData[z.id];
        const moisture = d?.online ? `${d.soil_moisture}%` : '--';
        const pump = d?.online ? (d.pump_status === 'ON' ? 'ACTIVE' : 'OFF') : 'OFFLINE';
        return `
            <div class="card sensor-card" style="padding: 15px; border-left: 5px solid ${d?.online ? 'var(--primary)' : 'var(--danger)'}">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                    <h4 style="margin: 0;">${z.name}</h4>
                    <span class="value ${d?.online ? 'status-on' : 'status-off'}" style="font-size: 0.7rem; padding: 2px 8px;">${d?.online ? 'ONLINE' : 'OFFLINE'}</span>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                    <div style="text-align: left;"><small style="color: var(--text-muted);">Moisture</small><div style="font-size: 1.2rem; font-weight: 700;">${moisture}</div></div>
                    <div style="text-align: right;"><small style="color: var(--text-muted);">Pump</small><div style="font-size: 1.2rem; font-weight: 700; color: ${pump === 'ACTIVE' ? 'var(--success)' : 'inherit'}">${pump}</div></div>
                </div>
            </div>
        `;
    }).join('');
}

function renderZoneSelector() {
    const select = document.getElementById('zone-select');
    if (!select) return;
    select.innerHTML = zones.map(z => `<option value="${z.id}" ${z.id === currentZoneId ? 'selected' : ''}>${z.name}</option>`).join('');
    updateDashboardForSelectedZone();
}

function updateDashboardForSelectedZone() {
    const zone = zones.find(z => z.id === currentZoneId);
    if (zone) document.getElementById('current-zone-detail-name').innerText = `Details: ${zone.name}`;
    if (zonesData[currentZoneId]) updateDashboardUI(zonesData[currentZoneId]);
}

function updateDashboardUI(data) {
    if (!data) return;
    document.getElementById('moisture-val').innerText = `${data.soil_moisture}%`;
    document.getElementById('temp-val').innerText = `${data.temperature}°C`;
    document.getElementById('humidity-val').innerText = `${data.humidity}%`;
    document.getElementById('tank-val').innerText = `${data.tank_level}%`;
    document.getElementById('tank-percentage-text').innerText = `${data.tank_level}%`;

    const bar = document.getElementById('tank-progress-bar');
    if (bar) { bar.style.width = `${data.tank_level}%`; bar.style.backgroundColor = data.tank_level < 20 ? "var(--danger)" : "#0288d1"; }

    if (document.getElementById('pump-toggle')) document.getElementById('pump-toggle').checked = data.pump_status === "ON";
    document.getElementById('pump-status-text').innerText = data.pump_status === "ON" ? "PUMP ACTIVE" : "PUMP INACTIVE";

    document.getElementById('stat-pump').innerText = data.pump_status === "ON" ? "Running" : "Idle";
    document.getElementById('stat-pump').className = `value ${data.pump_status === "ON" ? 'status-on' : 'status-off'}`;

    document.getElementById('stat-sensors').innerText = "Active";
    document.getElementById('stat-sensors').className = "value status-on";
}

function setSystemStatus(online) {
    const pill = document.getElementById('connection-status');
    if (pill) pill.className = `status-pill ${online ? 'connected' : 'disconnected'}`;
    document.getElementById('status-text').innerText = online ? "Connected" : "Disconnected";
    document.getElementById('stat-esp').innerText = online ? "Online" : "Offline";
    document.getElementById('stat-esp').className = `value ${online ? 'status-on' : 'status-off'}`;
}

async function fetchWeather() {
    try {
        const res = await fetch(`https://wttr.in/${CITY}?format=j1`);
        const data = await res.json();
        const current = data.current_condition[0];
        document.getElementById('weather-temp').innerText = `${current.temp_C}°C`;
        document.getElementById('weather-desc').innerText = current.weatherDesc[0].value;
        if (data.weather && data.weather[0].hourly) {
            rainProbability = parseInt(data.weather[0].hourly[0].chanceofrain);
            document.getElementById('rain-prob').innerText = `${rainProbability}%`;
        }
        for(let i=0; i<3; i++) {
            const dayData = data.weather[i];
            const dateObj = new Date(dayData.date);
            const dayName = i === 0 ? "Today" : (i === 1 ? "Tomorrow" : dateObj.toLocaleDateString([], { weekday: 'short', day: 'numeric' }));
            const fDay = document.getElementById(`f-day-${i+1}`);
            if (fDay) fDay.innerText = dayName;
            const fTemp = document.getElementById(`f-temp-${i+1}`);
            if (fTemp) fTemp.innerText = `${dayData.avgtempC}°C`;
            const fIcon = document.querySelector(`#f-icon-${i+1} i`);
            if (fIcon && dayData.hourly && dayData.hourly[4]) {
                const desc = dayData.hourly[4].weatherDesc[0].value.toLowerCase();
                if (desc.includes('sun')) fIcon.className = 'fas fa-sun animate-sun';
                else if (desc.includes('rain')) fIcon.className = 'fas fa-cloud-showers-heavy animate-rain';
                else fIcon.className = 'fas fa-cloud animate-cloud';
            }
        }
    } catch (e) { console.error("Weather fetch error:", e); }
}

async function togglePump(zoneId, on) {
    const zone = zones.find(z => z.id === zoneId);
    if (!zone) return;
    try {
        const response = await fetch(`${zone.ip}/control-pump?status=${on ? 'ON' : 'OFF'}`, { method: 'GET' });
        if (response.ok) fetchAllZonesData();
    } catch (err) {}
}

function startSystem() {
    fetchAllZonesData(); fetchWeather();
    pollInterval = setInterval(() => { fetchAllZonesData(); checkSchedule(); }, 5000);
    weatherInterval = setInterval(fetchWeather, 600000);
}
function stopSystem() { clearInterval(pollInterval); clearInterval(weatherInterval); }

function formatTime12h(time24) {
    if (!time24) return "--:--";
    let [hours, minutes] = time24.split(':');
    let ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${hours}:${minutes} ${ampm}`;
}

function saveSchedule() {
    const time = document.getElementById('sched-time').value;
    const duration = document.getElementById('sched-duration').value;
    if (!time || !duration) return alert("Please set time and duration");
    const newSchedule = { id: Date.now(), time, duration, lastRun: null };
    activeSchedules.push(newSchedule);
    localStorage.setItem('activeSchedules', JSON.stringify(activeSchedules));
    loadSchedule();
    alert("Timer added for " + formatTime12h(time));
}

function loadSchedule() {
    const container = document.getElementById('active-schedules-list');
    if (!container) return;
    if (activeSchedules.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:#999; padding:20px;">No active timers.</p>';
        return;
    }
    container.innerHTML = activeSchedules.map(s => `
        <div class="card advisor-result" style="margin-bottom: 10px; border: 1px dashed var(--primary); display: flex; justify-content: space-between; align-items: center;">
            <div>
                <p style="font-size: 0.85rem; margin-bottom: 5px;">TIME: <strong>${formatTime12h(s.time)}</strong></p>
                <h4 style="color: var(--primary);">${s.duration} MINUTES</h4>
            </div>
            <button class="cancel-schedule-btn btn-icon" data-id="${s.id}" style="background: var(--danger); color: white;"><i class="fas fa-trash-alt"></i></button>
        </div>
    `).join('');
    container.querySelectorAll('.cancel-schedule-btn').forEach(btn => {
        btn.onclick = () => {
            activeSchedules = activeSchedules.filter(s => s.id != btn.dataset.id);
            localStorage.setItem('activeSchedules', JSON.stringify(activeSchedules));
            loadSchedule();
        };
    });
}

function checkSchedule() {
    const now = new Date();
    const currentTime = now.getHours().toString().padStart(2, '0') + ":" + now.getMinutes().toString().padStart(2, '0');
    let updated = false;
    activeSchedules.forEach(schedule => {
        if (currentTime === schedule.time && schedule.lastRun !== now.toLocaleDateString()) {
            if (isAdvancedMode && rainProbability > 60) {
                schedule.lastRun = now.toLocaleDateString();
                saveToHistory("System", "Schedule skipped: High Rain Prob", "0 min");
                updated = true;
                return;
            }
            const hour = now.getHours();
            if (isAdvancedMode && hour >= 12 && hour <= 16 && currentMoistureValue > 20) {
                saveToHistory("System", "Schedule delayed: High Evaporation", "0 min");
                return;
            }
            schedule.lastRun = now.toLocaleDateString();
            togglePump(currentZoneId, true);
            setTimeout(() => togglePump(currentZoneId, false), schedule.duration * 60000);
            saveToHistory("System", "Scheduled watering started", schedule.duration + " min");
            updated = true;
        }
    });
    if (updated) localStorage.setItem('activeSchedules', JSON.stringify(activeSchedules));
}

function renderCustomCropsList() {
    const list = document.getElementById('custom-crops-list');
    if (!list) return;
    if (customCropProfiles.length === 0) {
        list.innerHTML = '<p style="text-align: center; color: #999; font-size: 0.85rem;">No custom crops yet.</p>';
        return;
    }
    list.innerHTML = customCropProfiles.map(c => `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; background: #fff; border: 1px solid #eee; margin-bottom: 5px; border-radius: 8px;">
            <span><strong>${c.name}</strong> (${c.min}% - ${c.max}%)</span>
            <button class="delete-custom-crop btn-icon" data-name="${c.name}" style="color: var(--danger);"><i class="fas fa-times"></i></button>
        </div>
    `).join('');
    list.querySelectorAll('.delete-custom-crop').forEach(btn => {
        btn.onclick = () => {
            customCropProfiles = customCropProfiles.filter(c => c.name !== btn.dataset.name);
            localStorage.setItem('customCropProfiles', JSON.stringify(customCropProfiles));
            renderCustomCropsList();
            populateCropSelectors();
        };
    });
}

function addCustomCrop() {
    const name = document.getElementById('new-crop-name').value.trim();
    const min = parseInt(document.getElementById('new-crop-min').value);
    const max = parseInt(document.getElementById('new-crop-max').value);
    if (!name || isNaN(min) || isNaN(max)) return alert("Please fill all fields correctly.");
    customCropProfiles.push({ name, min, max });
    localStorage.setItem('customCropProfiles', JSON.stringify(customCropProfiles));
    document.getElementById('new-crop-name').value = '';
    document.getElementById('new-crop-min').value = '';
    document.getElementById('new-crop-max').value = '';
    renderCustomCropsList();
    populateCropSelectors();
    alert("Custom crop created!");
}

function populateCropSelectors() {
    const customGroup = document.getElementById('custom-crops-group');
    if (!customGroup) return;
    customGroup.innerHTML = customCropProfiles.map(c => `<option value="${c.name}">${c.name}</option>`).join('');
}

function updateMoistureAdvisor() {
    const appliedCrop = localStorage.getItem('appliedCrop');
    if (!appliedCrop) return;
    const customProfile = customCropProfiles.find(c => c.name === appliedCrop);
    const threshold = customProfile || customThresholds[appliedCrop] || moistureCrops[appliedCrop];
    if (!threshold) return;
    document.getElementById('moisture-advisor-result').classList.remove('hidden');
    document.getElementById('m-res-crop-name').innerText = appliedCrop;
    document.getElementById('m-res-current').innerText = `${currentMoistureValue}%`;
    document.getElementById('m-res-ideal-range').innerText = `${threshold.min}% - ${threshold.max}%`;
    document.getElementById('m-res-custom-range').innerText = (customProfile || customThresholds[appliedCrop]) ? "Customized" : "Default";
    const statusBadge = document.getElementById('m-status-indicator');
    const recommendText = document.getElementById('m-res-recommend');
    if (currentMoistureValue < threshold.min) {
        statusBadge.innerText = "Status: Soil is DRY"; statusBadge.className = "status-badge status-dry";
        recommendText.innerText = "Watering is recommended.";
        if (isAutoMode) {
            if (isAdvancedMode && rainProbability > 60) return;
            const hour = new Date().getHours();
            if (isAdvancedMode && hour >= 12 && hour <= 16 && currentMoistureValue > 20) return;
            togglePump(currentZoneId, true);
        }
    } else if (currentMoistureValue > threshold.max) {
        statusBadge.innerText = "Status: TOO WET"; statusBadge.className = "status-badge status-high";
        recommendText.innerText = "Do not water.";
        if (isAutoMode) togglePump(currentZoneId, false);
    } else {
        statusBadge.innerText = "Status: OPTIMAL"; statusBadge.className = "status-badge status-optimal";
        recommendText.innerText = "Ideal moisture levels.";
    }
}

function updateModeUI() {
    const text = isAutoMode ? "AUTO MODE ACTIVE" : "MANUAL CONTROL";
    if (document.getElementById('mode-status-text')) document.getElementById('mode-status-text').innerText = text;
    const headerSelect = document.getElementById('header-mode-select');
    if (headerSelect) {
        headerSelect.value = isAutoMode ? 'auto' : 'manual';
        if (isAutoMode) { headerSelect.style.background = "rgba(255,255,255,0.2)"; headerSelect.style.color = "white"; }
        else { headerSelect.style.background = "#ffab91"; headerSelect.style.color = "#d32f2f"; }
    }
}

function renderZonesMgmt() {
    const list = document.getElementById('zones-mgmt-list');
    if (!list) return;
    list.innerHTML = zones.map(z => `<div class="zone-mgmt-item" style="display:flex; justify-content:space-between; align-items:center; padding: 12px; background: #fff; border: 1px solid #eee; margin-bottom: 8px; border-radius:10px;">
        <span><strong>${z.name}</strong><br><small style="color:#666">${z.ip}</small></span>
        <button class="delete-zone-btn btn-icon" data-id="${z.id}" style="color:var(--danger); background:#fff5f5"><i class="fas fa-trash"></i></button>
    </div>`).join('');
    list.querySelectorAll('.delete-zone-btn').forEach(btn => {
        btn.onclick = () => {
            if (confirm("Delete this zone?")) {
                zones = zones.filter(z => z.id !== btn.dataset.id);
                localStorage.setItem('zones', JSON.stringify(zones));
                renderZoneSelector(); renderZonesMgmt();
            }
        };
    });
}

function addZone() {
    const name = document.getElementById('new-zone-name').value;
    const ip = document.getElementById('new-zone-ip').value;
    if (!name || !ip) return alert("Enter name and IP");
    zones.push({ id: 'zone_' + Date.now(), name, ip: ip.startsWith('http') ? ip : 'http://' + ip });
    localStorage.setItem('zones', JSON.stringify(zones));
    document.getElementById('new-zone-name').value = '';
    document.getElementById('new-zone-ip').value = '';
    renderZoneSelector(); renderZonesMgmt();
}

function updateAdvancedUI() {
    const isAdvanced = localStorage.getItem('isAdvancedMode') === 'true';
    const financeNav = document.getElementById('nav-finance');
    const customCropsCard = document.getElementById('card-custom-crops');
    const portabilityCard = document.getElementById('card-portability');
    if (financeNav) financeNav.classList.toggle('hidden', !isAdvanced);
    if (customCropsCard) customCropsCard.classList.toggle('hidden', !isAdvanced);
    if (portabilityCard) portabilityCard.classList.toggle('hidden', !isAdvanced);
}

function triggerAlert(type, message) {
    const container = document.getElementById('alerts-container');
    if (!container) return;
    const alertDiv = document.createElement('div');
    alertDiv.className = `alert alert-${type}`;
    alertDiv.innerHTML = `<i class="fas fa-exclamation-triangle"></i><span>${message}</span>`;
    container.prepend(alertDiv);
    setTimeout(() => alertDiv.remove(), 10000);
}

// --- Universal Click Handler ---
document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('.tab-btn');
    if (tabBtn) {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        tabBtn.classList.add('active');
        const targetTab = tabBtn.getAttribute('data-tab');
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.toggle('hidden', content.id !== `${targetTab}-tab`);
        });
        if (targetTab === 'charts') setTimeout(initCharts, 100);
        if (targetTab === 'diary') loadDiaryEntries();
        if (targetTab === 'finance') updateUsageUI();
    }
    if (e.target.closest('.theme-toggle-btn')) {
        const theme = e.target.closest('.theme-toggle-btn').dataset.theme;
        document.body.className = theme + '-theme';
        localStorage.setItem('theme', theme);
    }
    if (e.target.id === 'add-zone-btn') addZone();
    if (e.target.id === 'apply-crop-btn') {
        const crop = document.getElementById('moisture-crop-select').value;
        if (crop) {
            localStorage.setItem('appliedCrop', crop);
            updateMoistureAdvisor();
        }
    }
    if (e.target.id === 'save-schedule-btn') saveSchedule();
    if (e.target.id === 'save-rate-btn') {
        waterRate = parseFloat(document.getElementById('water-rate-input').value);
        localStorage.setItem('waterRate', waterRate);
        updateUsageUI();
        alert("Water rate saved.");
    }
    if (e.target.id === 'save-budget-btn') {
        monthlyBudget = parseFloat(document.getElementById('monthly-budget-input').value);
        localStorage.setItem('monthlyBudget', monthlyBudget);
        updateUsageUI();
        alert("Monthly budget updated.");
    }
    if (e.target.id === 'reset-data-btn') {
        if (confirm("Are you sure? This will clear all usage, history, and settings!")) {
            localStorage.clear();
            location.reload();
        }
    }
    if (e.target.id === 'edit-threshold-btn') document.getElementById('threshold-edit-form').classList.toggle('hidden');
    if (e.target.id === 'save-threshold-btn') {
        const crop = localStorage.getItem('appliedCrop');
        const min = parseInt(document.getElementById('custom-min').value);
        const max = parseInt(document.getElementById('custom-max').value);
        if (crop && !isNaN(min) && !isNaN(max)) {
            customThresholds[crop] = { min, max };
            localStorage.setItem('customThresholds', JSON.stringify(customThresholds));
            updateMoistureAdvisor();
            document.getElementById('threshold-edit-form').classList.add('hidden');
        }
    }
    if (e.target.id === 'about-us-btn') document.getElementById('about-modal').classList.remove('hidden');
    if (e.target.id === 'close-modal' || e.target.id === 'about-modal') document.getElementById('about-modal').classList.add('hidden');
    if (e.target.id === 'add-diary-entry-btn') handleAddDiaryEntry();
    if (e.target.id === 'add-custom-crop-btn') addCustomCrop();
    if (e.target.id === 'clear-history-btn') clearHistory();
});

document.getElementById('zone-select').onchange = (e) => {
    currentZoneId = e.target.value;
    localStorage.setItem('currentZoneId', currentZoneId);
    updateDashboardForSelectedZone();
};
document.getElementById('header-mode-select').onchange = (e) => {
    isAutoMode = e.target.value === 'auto';
    localStorage.setItem('isAutoMode', isAutoMode);
    updateModeUI();
};
document.getElementById('pump-toggle').onchange = (e) => {
    if (isAutoMode) {
        alert("Switch to MANUAL mode to control the pump.");
        e.target.checked = zonesData[currentZoneId]?.pump_status === "ON";
        return;
    }
    togglePump(currentZoneId, e.target.checked);
};
document.getElementById('advanced-features-toggle').onchange = (e) => {
    localStorage.setItem('isAdvancedMode', e.target.checked);
    updateAdvancedUI();
};
document.getElementById('change-password-form').onsubmit = async (e) => {
    e.preventDefault();
    const newPass = document.getElementById('new-pass').value;
    try {
        await auth.currentUser.updatePassword(newPass);
        alert("Password updated successfully!");
        e.target.reset();
    } catch (err) { alert(err.message); }
};
