// Next Level Ultra - Habit Tracker JavaScript
class HabitTracker {
    constructor() {
        this.storageKey = 'nextlevel.ultra.v3';
        this.state = this.loadState();
        this.activeTab = 'dashboard';
        this.init();
    }

    init() {
        this.createDefaultMissions();
        this.createCurrentWeek();
        this.render();
        this.setupEventListeners();
        this.registerServiceWorker();
    }

    // Default missions
    getDefaultMissions() {
        return [
            { id: 'no-bn', name: 'No BN', weight: 3, polarity: 'pos', active: true },
            { id: 'workout', name: '💪 Workout', weight: 2, polarity: 'pos', active: true },
            { id: 'clean-diet', name: '🥗 Clean Diet', weight: 2, polarity: 'pos', active: true },
            { id: 'read', name: '📚 Read', weight: 1, polarity: 'pos', active: true },
            { id: 'cold-shower', name: '🧊 Cold Shower', weight: 1, polarity: 'pos', active: true },
            { id: 'meditation', name: '🧘 Meditation', weight: 1, polarity: 'pos', active: true },
            { id: 'early-sleep', name: '😴 Early Sleep', weight: 1, polarity: 'pos', active: true },
            { id: 'social-media', name: '📱 Social Media', weight: 2, polarity: 'neg', active: true }
        ];
    }

    // Date utilities
    getWeekBounds(date = new Date()) {
        const d = new Date(date);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday as start
        
        const monday = new Date(d.setDate(diff));
        monday.setHours(0, 0, 0, 0);
        
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        sunday.setHours(23, 59, 59, 999);
        
        return {
            startISO: monday.toISOString().split('T')[0],
            endISO: sunday.toISOString().split('T')[0]
        };
    }

    formatWeekRange(startISO, endISO) {
        const start = new Date(startISO);
        const end = new Date(endISO);
        
        const startMonth = start.toLocaleDateString('en-US', { month: 'short' });
        const endMonth = end.toLocaleDateString('en-US', { month: 'short' });
        const startDay = start.getDate();
        const endDay = end.getDate();
        
        if (startMonth === endMonth) {
            return `${startMonth} ${startDay} - ${endDay}`;
        }
        return `${startMonth} ${startDay} - ${endMonth} ${endDay}`;
    }

    getTodayISO() {
        return new Date().toISOString().split('T')[0];
    }

    getDayOfWeek() {
        const day = new Date().getDay();
        return day === 0 ? 6 : day - 1; // Convert to Monday = 0, Sunday = 6
    }

    isFridayOrWeekend() {
        const day = this.getDayOfWeek();
        return day >= 4; // Friday, Saturday, Sunday
    }

    // State management
    loadState() {
        try {
            const stored = localStorage.getItem(this.storageKey);
            return stored ? JSON.parse(stored) : this.getDefaultState();
        } catch (error) {
            console.error('Failed to load state:', error);
            return this.getDefaultState();
        }
    }

    saveState() {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(this.state));
        } catch (error) {
            console.error('Failed to save state:', error);
        }
    }

    getDefaultState() {
        return {
            missions: [],
            currentWeek: null,
            settings: {
                displayName: 'Next Level Grinder',
                avatarUrl: '',
                incomeEnabled: false,
                incomeWeeklyGoal: 1000,
                incomeCurrency: 'USD'
            },
            reflection: {
                wins: '',
                losses: '',
                lessons: ''
            }
        };
    }

    createDefaultMissions() {
        if (!this.state.missions || this.state.missions.length === 0) {
            this.state.missions = this.getDefaultMissions();
            this.saveState();
        }
    }

    createCurrentWeek() {
        const { startISO, endISO } = this.getWeekBounds();
        const weekId = `${startISO}_${endISO}`;
        
        if (!this.state.currentWeek || this.state.currentWeek.weekId !== weekId) {
            const dayEntries = [];
            for (let i = 0; i < 7; i++) {
                const date = new Date(startISO);
                date.setDate(date.getDate() + i);
                dayEntries.push({
                    dateISO: date.toISOString().split('T')[0],
                    pointsByMission: {},
                    note: '',
                    income: []
                });
            }
            
            this.state.currentWeek = {
                weekId,
                startISO,
                endISO,
                templateSnapshot: [...this.state.missions],
                dayEntries,
                totals: { earned: 0, possible: 0, pct: 0, incomeTotal: 0 }
            };
            this.saveState();
        }
    }

    // Dot management
    toggleDot(missionId, dotIndex) {
        const todayISO = this.getTodayISO();
        const dayEntry = this.state.currentWeek.dayEntries.find(day => day.dateISO === todayISO);
        
        if (!dayEntry) return;
        
        if (!dayEntry.pointsByMission[missionId]) {
            dayEntry.pointsByMission[missionId] = [];
        }
        
        const points = dayEntry.pointsByMission[missionId];
        while (points.length <= dotIndex) {
            points.push(0);
        }
        
        // Cycle through dot states: 0 → 1 → -1 → 0.5 → 0
        const currentValue = points[dotIndex];
        switch (currentValue) {
            case 0:
                points[dotIndex] = 1;
                break;
            case 1:
                points[dotIndex] = -1;
                break;
            case -1:
                points[dotIndex] = 0.5;
                break;
            case 0.5:
            default:
                points[dotIndex] = 0;
                break;
        }
        
        this.calculateTotals();
        this.saveState();
        this.render();
    }

    // Calculations
    calculateTotals() {
        if (!this.state.currentWeek) return;
        
        let earned = 0;
        let possible = 0;
        let incomeTotal = 0;
        
        const activeMissions = this.state.missions.filter(m => m.active);
        
        // Calculate possible points
        activeMissions.forEach(mission => {
            possible += mission.weight * 7; // 7 days
        });
        
        // Calculate earned points and income
        this.state.currentWeek.dayEntries.forEach(day => {
            // Sum income for the day
            day.income.forEach(entry => {
                incomeTotal += entry.amt;
            });
            
            // Sum points for the day
            activeMissions.forEach(mission => {
                const points = day.pointsByMission[mission.id] || [];
                const dailyTotal = points.reduce((sum, point) => sum + point, 0);
                earned += dailyTotal;
            });
        });
        
        const pct = possible > 0 ? Math.round((earned / possible) * 100) : 0;
        
        this.state.currentWeek.totals = { earned, possible, pct, incomeTotal };
    }

    calculateEnergy() {
        if (!this.state.currentWeek) return { energy: 0, positive: 0, negative: 0 };
        
        const activeMissions = this.state.missions.filter(m => m.active);
        const positiveMissions = activeMissions.filter(m => m.polarity === 'pos');
        const negativeMissions = activeMissions.filter(m => m.polarity === 'neg');
        
        let positiveEarned = 0;
        let positivePossible = 0;
        let negativeEarned = 0;
        let negativePossible = 0;
        
        this.state.currentWeek.dayEntries.forEach(day => {
            positiveMissions.forEach(mission => {
                const points = day.pointsByMission[mission.id] || [];
                const dailyTotal = points.reduce((sum, point) => sum + point, 0);
                positiveEarned += dailyTotal;
                positivePossible += mission.weight;
                
                // Special case: No BN gets 2x weight for energy calculation
                if (mission.id === 'no-bn') {
                    positiveEarned += dailyTotal; // Double the contribution
                    positivePossible += mission.weight; // Double the possible
                }
            });
            
            negativeMissions.forEach(mission => {
                const points = day.pointsByMission[mission.id] || [];
                const dailyTotal = points.reduce((sum, point) => sum + point, 0);
                negativeEarned += dailyTotal;
                negativePossible += mission.weight;
            });
        });
        
        const posRatio = positivePossible > 0 ? positiveEarned / positivePossible : 0;
        const negPenalty = negativePossible > 0 ? negativeEarned / negativePossible : 0;
        
        // Clamp to 0-1 range, then convert to percentage
        const energy = Math.max(0, Math.min(1, (posRatio - negPenalty + 1) / 2)) * 100;
        const positive = Math.round(posRatio * 100);
        const negative = Math.round(negPenalty * 100);
        
        return { energy: Math.round(energy), positive, negative };
    }

    // UI Management
    switchTab(tabName) {
        this.activeTab = tabName;
        
        // Update tab buttons
        document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
        document.getElementById(`tab-${tabName}`).classList.add('active');
        
        // Show/hide content
        ['dashboard-content', 'report-content', 'template-content'].forEach(id => {
            document.getElementById(id).classList.add('hidden');
        });
        document.getElementById(`${tabName}-content`).classList.remove('hidden');
        
        if (tabName === 'report') {
            this.renderReport();
        } else if (tabName === 'template') {
            this.renderTemplate();
        }
    }

    render() {
        this.renderHeader();
        this.renderMissions();
        this.renderEnergyBar();
        this.renderPerformanceAlert();
    }

    renderHeader() {
        const { startISO, endISO } = this.state.currentWeek;
        const weekRange = this.formatWeekRange(startISO, endISO);
        const weekNumber = Math.ceil((new Date().getTime() - new Date(new Date().getFullYear(), 0, 1).getTime()) / (24 * 60 * 60 * 1000 * 7));
        
        document.getElementById('displayName').textContent = this.state.settings.displayName;
        document.getElementById('weekRange').textContent = weekRange;
        document.getElementById('weekDetails').textContent = `Week ${weekNumber}, ${new Date().getFullYear()}`;
        
        const { earned, possible, pct } = this.state.currentWeek.totals;
        document.getElementById('weekProgress').style.width = `${pct}%`;
        document.getElementById('weekPoints').textContent = `${earned}/${possible} points`;
        document.getElementById('weekPercentage').textContent = `${pct}%`;
    }

    renderMissions() {
        const container = document.getElementById('missions-container');
        const activeMissions = this.state.missions.filter(m => m.active);
        const todayISO = this.getTodayISO();
        const todayData = this.state.currentWeek.dayEntries.find(day => day.dateISO === todayISO);
        
        container.innerHTML = '';
        
        activeMissions.forEach(mission => {
            const points = todayData?.pointsByMission[mission.id] || [];
            const card = document.createElement('div');
            card.className = 'card';
            
            const dotsHTML = Array.from({ length: mission.weight }).map((_, index) => {
                const dotIndex = mission.weight - 1 - index;
                const value = points[dotIndex] || 0;
                let dotClass = 'dot';
                if (value === 1) dotClass += ' filled';
                else if (value === -1) dotClass += ' negative';
                else if (value === 0.5) dotClass += ' partial';
                
                return `<div class="${dotClass}" onclick="habitTracker.toggleDot('${mission.id}', ${dotIndex})"></div>`;
            }).join('');
            
            card.innerHTML = `
                <div class="mission-header">
                    <button class="mission-name" onclick="habitTracker.showMissionInfo('${mission.id}')">
                        ${mission.name}
                    </button>
                    <span class="mission-weight ${mission.polarity === 'neg' ? 'negative' : ''}">
                        Weight: ${mission.weight} ${mission.polarity === 'neg' ? '(NEG)' : ''}
                    </span>
                </div>
                <div class="dots-container">
                    ${dotsHTML}
                </div>
            `;
            
            container.appendChild(card);
        });
    }

    renderEnergyBar() {
        const energyData = this.calculateEnergy();
        document.getElementById('energyFill').style.width = `${energyData.energy}%`;
        document.getElementById('energyText').textContent = `${energyData.energy}% Energy`;
    }

    renderPerformanceAlert() {
        const alertElement = document.getElementById('performance-alert');
        const { pct } = this.state.currentWeek.totals;
        const isFridayOrWeekend = this.isFridayOrWeekend();
        
        if (isFridayOrWeekend && pct <= 49) {
            alertElement.className = 'alert warning';
            alertElement.innerHTML = `
                <div style="font-weight: 500;">⚠️ Critical time to focus!</div>
                <div style="font-size: 0.875rem; margin-top: 0.25rem;">
                    You're at ${pct}% - push harder to hit your weekly goals!
                </div>
            `;
            alertElement.classList.remove('hidden');
        } else if (isFridayOrWeekend && pct >= 80) {
            alertElement.className = 'alert success';
            alertElement.innerHTML = `
                <div style="font-weight: 500;">🎯 Excellent progress!</div>
                <div style="font-size: 0.875rem; margin-top: 0.25rem;">
                    You're crushing it at ${pct}%!
                </div>
            `;
            alertElement.classList.remove('hidden');
        } else {
            alertElement.classList.add('hidden');
        }
    }

    renderReport() {
        const { pct } = this.state.currentWeek.totals;
        let badge = 'Bronze';
        if (pct >= 90) badge = 'Platinum';
        else if (pct >= 80) badge = 'Gold';
        else if (pct >= 70) badge = 'Silver';
        
        document.getElementById('badge-level').textContent = `${badge} Level`;
        document.getElementById('badge-percentage').textContent = `${pct}% Completion`;
        
        // Load reflection text
        document.getElementById('winsText').value = this.state.reflection.wins;
        document.getElementById('lossesText').value = this.state.reflection.losses;
        document.getElementById('lessonsText').value = this.state.reflection.lessons;
    }

    renderTemplate() {
        document.getElementById('displayNameInput').value = this.state.settings.displayName;
        
        const editor = document.getElementById('mission-editor');
        editor.innerHTML = '';
        
        this.state.missions.forEach((mission, index) => {
            const missionDiv = document.createElement('div');
            missionDiv.className = 'card';
            missionDiv.innerHTML = `
                <div style="display: grid; grid-template-columns: 1fr auto; gap: 1rem; align-items: center;">
                    <div>
                        <input type="text" class="input" value="${mission.name}" 
                               onchange="habitTracker.updateMission(${index}, 'name', this.value)" style="margin-bottom: 0.5rem;">
                        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0.5rem;">
                            <select class="input" onchange="habitTracker.updateMission(${index}, 'weight', parseInt(this.value))">
                                ${[1,2,3,4,5,6,7].map(w => `<option value="${w}" ${mission.weight === w ? 'selected' : ''}>Weight: ${w}</option>`).join('')}
                            </select>
                            <select class="input" onchange="habitTracker.updateMission(${index}, 'polarity', this.value)">
                                <option value="pos" ${mission.polarity === 'pos' ? 'selected' : ''}>Positive</option>
                                <option value="neg" ${mission.polarity === 'neg' ? 'selected' : ''}>Negative</option>
                            </select>
                            <label style="display: flex; align-items: center; gap: 0.5rem; font-size: 0.875rem;">
                                <input type="checkbox" ${mission.active ? 'checked' : ''} 
                                       onchange="habitTracker.updateMission(${index}, 'active', this.checked)">
                                Active
                            </label>
                        </div>
                    </div>
                    <button class="button" style="background-color: var(--destructive); width: auto; padding: 0.5rem;" 
                            onclick="habitTracker.deleteMission(${index})">Delete</button>
                </div>
            `;
            editor.appendChild(missionDiv);
        });
    }

    // Event handlers
    setupEventListeners() {
        // Today's note
        document.getElementById('todayNote').addEventListener('blur', (e) => {
            const todayISO = this.getTodayISO();
            const dayEntry = this.state.currentWeek.dayEntries.find(day => day.dateISO === todayISO);
            if (dayEntry) {
                dayEntry.note = e.target.value;
                this.saveState();
            }
        });

        // Reflection textareas
        ['winsText', 'lossesText', 'lessonsText'].forEach(id => {
            document.getElementById(id).addEventListener('blur', (e) => {
                const field = id.replace('Text', '').replace('wins', 'wins').replace('losses', 'losses').replace('lessons', 'lessons');
                this.state.reflection[field] = e.target.value;
                this.saveState();
            });
        });

        // Display name
        document.getElementById('displayNameInput').addEventListener('change', (e) => {
            this.state.settings.displayName = e.target.value;
            this.saveState();
            this.renderHeader();
        });
    }

    // Mission management
    updateMission(index, field, value) {
        this.state.missions[index][field] = value;
        this.calculateTotals();
        this.saveState();
        this.render();
    }

    deleteMission(index) {
        if (confirm('Are you sure you want to delete this mission?')) {
            this.state.missions.splice(index, 1);
            this.calculateTotals();
            this.saveState();
            this.render();
            this.renderTemplate();
        }
    }

    addNewMission() {
        const newMission = {
            id: `mission-${Date.now()}`,
            name: 'New Mission',
            weight: 1,
            polarity: 'pos',
            active: true
        };
        this.state.missions.push(newMission);
        this.saveState();
        this.renderTemplate();
    }

    showMissionInfo(missionId) {
        if (missionId === 'no-bn') {
            alert('No BN = No Busting Nuts, porn, casual sex');
        }
    }

    // Copy functionality
    copySkoolCaption() {
        const { totals } = this.state.currentWeek;
        const { energy } = this.calculateEnergy();
        
        let badge = 'Bronze';
        if (totals.pct >= 90) badge = 'Platinum';
        else if (totals.pct >= 80) badge = 'Gold';
        else if (totals.pct >= 70) badge = 'Silver';
        
        const activeMissions = this.state.missions.filter(m => m.active);
        const missionProgress = activeMissions.map(mission => {
            let earned = 0;
            let possible = mission.weight * 7;
            
            this.state.currentWeek.dayEntries.forEach(day => {
                const points = day.pointsByMission[mission.id] || [];
                earned += points.reduce((sum, point) => sum + point, 0);
            });
            
            const pct = possible > 0 ? Math.round((earned / possible) * 100) : 0;
            return `${mission.name}: ${pct}%`;
        });
        
        const caption = `
**Week ${new Date().getFullYear()} - ${badge} Level ${totals.pct}%**

**Mission Progress:**
${missionProgress.join('\\n')}

**Weekly Energy:** ${energy}%

**Reflection:**
🏆 **Wins:** ${this.state.reflection.wins || 'None'}
❌ **L's:** ${this.state.reflection.losses || 'None'}  
💡 **Lessons:** ${this.state.reflection.lessons || 'None'}

#NextLevelUltra #HabitTracking #SelfImprovement
        `.trim();
        
        navigator.clipboard.writeText(caption).then(() => {
            alert('Caption copied to clipboard!');
        });
    }

    // PWA functionality
    registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('/sw.js')
                    .then((registration) => {
                        console.log('SW registered: ', registration);
                    })
                    .catch((registrationError) => {
                        console.log('SW registration failed: ', registrationError);
                    });
            });
        }
    }
}

// Global functions for HTML onclick handlers
let habitTracker;

function switchTab(tabName) {
    habitTracker.switchTab(tabName);
}

function copySkoolCaption() {
    habitTracker.copySkoolCaption();
}

function addNewMission() {
    habitTracker.addNewMission();
}

// Initialize the app
document.addEventListener('DOMContentLoaded', () => {
    habitTracker = new HabitTracker();
});