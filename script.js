class PrintJob {
    constructor(id, name, pages, priority) {
        this.id = id;
        this.name = name;
        this.pages = pages;
        this.priority = priority; // 'standard' or 'urgent'
        this.timestamp = new Date();
    }
}

class PrintQueueCluster {
    constructor() {
        this.queue = [];
        this.history = [];
        this.jobCounter = 1;
        this.isPaused = false;
        this.totalProcessedPages = 0;
        this.totalUrgentJobs = 0;
        
        // Nodes (Printers) tracking state, hardware failure emulations, and ink algorithms
        this.printers = [
            { id: 1, element: document.getElementById('printer-1'), activeJob: null, timer: null, toner: 100, isJammed: false },
            { id: 2, element: document.getElementById('printer-2'), activeJob: null, timer: null, toner: 85, isJammed: false }
        ];

        this.initDOM();
        this.startUptimeClock();
    }

    initDOM() {
        this.elDocName = document.getElementById('doc-name');
        this.elDocPages = document.getElementById('doc-pages');
        this.elDocPriority = document.getElementById('doc-priority');
        this.lblStatCount = document.getElementById('stat-count');
        this.lblStatTime = document.getElementById('stat-time');
        this.elQueueDisplay = document.getElementById('queue-display');
        this.elHistoryLog = document.getElementById('history-log');
        this.badgeQueue = document.getElementById('queue-badge');
        
        // Telemetry Dashboard
        this.elStatTotalProcessed = document.getElementById('stat-total-processed');
        this.elStatTotalUrgent = document.getElementById('stat-total-urgent');
        this.elStatHealth = document.getElementById('stat-health');
        
        // Setup control buttons
        document.getElementById('btn-enqueue').addEventListener('click', () => this.addJob());
        document.getElementById('btn-pause').addEventListener('click', (e) => this.togglePause(e));
        document.getElementById('btn-clear').addEventListener('click', () => this.purgeQueue());
        
        // Assign printer utility buttons
        this.printers.forEach(p => {
            const btnJam = p.element.querySelector('.fix-jam');
            const btnRefill = p.element.querySelector('.refill-toner');
            btnJam.addEventListener('click', () => this.resolveJam(p));
            btnRefill.addEventListener('click', () => this.refillToner(p));
        });

        // Printer Engine Pipeline execution heartbeat
        setInterval(() => this.clusterEngineLoop(), 1000);
        this.updateUI();
        
        this.logEvent("Engine booted. Ready to accept payloads.", "enqueued");
    }

    startUptimeClock() {
        let startTime = Date.now();
        const clockEl = document.getElementById('uptime-clock');
        setInterval(() => {
            let diff = Math.floor((Date.now() - startTime) / 1000);
            let h = String(Math.floor(diff / 3600)).padStart(2, '0');
            let m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
            let s = String(diff % 60).padStart(2, '0');
            if(clockEl) clockEl.textContent = `${h}:${m}:${s}`;
        }, 1000);
    }

    addJob() {
        const name = this.elDocName.value.trim() || `Payload_${this.jobCounter}`;
        let pages = parseInt(this.elDocPages.value);
        if (isNaN(pages) || pages < 1) pages = 1;
        const priority = this.elDocPriority.value;

        const job = new PrintJob(`SEQ-0x${(1000 + this.jobCounter).toString(16).toUpperCase()}`, name, pages, priority);
        this.jobCounter++;

        // Urgent Queue Splice Routine
        if (priority === 'urgent') {
            this.totalUrgentJobs++;
            let insertIndex = 0;
            while (insertIndex < this.queue.length && this.queue[insertIndex].priority === 'urgent') {
                insertIndex++;
            }
            this.queue.splice(insertIndex, 0, job);
            this.logEvent(`[OVERRIDE] ${job.name} spliced into priority line.`, 'urgent');
        } else {
            // Standard FIFO Routine
            this.queue.push(job);
            this.logEvent(`Assigned: ${job.name} -> End of Array.`, 'enqueued');
        }

        this.updateUI();
        
        // Reset Inputs
        this.elDocName.value = '';
        this.elDocPages.value = '1';
        this.elDocPriority.value = 'standard';
    }

    clusterEngineLoop() {
        if (this.isPaused) return;

        // Route payload to idle and healthy printers
        for (let printer of this.printers) {
            // Do not pull jobs if printer isn't functionally idle
            if (printer.activeJob === null && this.queue.length > 0 && !printer.isJammed && printer.toner > 0) {
                // Engine Pulling -> Queue.shift() removes from Index 0
                const job = this.queue.shift();
                this.assignJobToPrinter(printer, job);
                this.updateUI();
            }
        }
    }

    assignJobToPrinter(printer, job) {
        printer.activeJob = job;
        
        const elInfo = printer.element.querySelector('.p-info h4');
        const elStatus = printer.element.querySelector('.p-status');
        const elBar = printer.element.querySelector('.progress-bar');
        
        elInfo.innerHTML = `Extracting: <span>${job.name}</span>`;
        elStatus.textContent = `Printing (${job.pages} pgs)`;
        elStatus.className = 'p-status printing';
        
        // Sim time based on pages
        let totalTime = job.pages * 1200; // slightly slower for sim
        
        elBar.style.transition = 'none';
        elBar.style.width = '0%';
        
        setTimeout(() => {
            elBar.style.transition = `width ${totalTime}ms linear`;
            elBar.style.width = '100%';
        }, 50);

        printer.timer = setTimeout(() => {
             // Calculate 5% chance of paper jam strictly after attempting to finish
             const isJam = Math.random() < 0.05;
             if(isJam) {
                 this.triggerJam(printer, job);
             } else {
                 this.completeJob(printer, job);
             }
        }, totalTime);
    }

    completeJob(printer, job) {
        printer.activeJob = null;
        
        // Reduce toner: e.g. 5% per page
        printer.toner = Math.max(0, printer.toner - (job.pages * 2));
        
        this.totalProcessedPages += job.pages;
        
        const elInfo = printer.element.querySelector('.p-info h4');
        const elStatus = printer.element.querySelector('.p-status');
        const elBar = printer.element.querySelector('.progress-bar');
        
        elInfo.textContent = printer.id === 1 ? 'Node-1 [Alpha Jet]' : 'Node-2 [Beta Laser]';
        elBar.style.transition = 'none';
        elBar.style.width = '0%';
        
        if(printer.toner === 0) {
            elStatus.textContent = 'Hardware Halt - Toner Empty';
            elStatus.className = 'p-status error';
            this.logEvent(`Node-${printer.id} halted. Toner exhausted.`, 'error');
        } else {
            elStatus.textContent = 'Idle - Ready';
            elStatus.className = 'p-status idle';
            this.logEvent(`Processed: ${job.name} completed successfully.`, 'printed');
        }

        this.updatePrinterUI(printer);
        this.updateUI();
        this.clusterEngineLoop();
    }

    triggerJam(printer, job) {
        printer.activeJob = null; // Re-buffer logic could happen here, we'll let it fail
        printer.isJammed = true;
        
        // Re-push job to front of queue because it failed!
        this.queue.unshift(job);
        
        const elStatus = printer.element.querySelector('.p-status');
        const elBar = printer.element.querySelector('.progress-bar');
        
        elStatus.textContent = 'Hardware Fault - Paper Jam!';
        elStatus.className = 'p-status error';
        elBar.style.transition = 'none';
        elBar.style.width = '0%';
        
        this.logEvent(`[CRITICAL] Node-${printer.id} Paper Jam. Payload ${job.id} re-buffered.`, 'error');
        
        this.updatePrinterUI(printer);
        this.updateUI();
    }

    resolveJam(printer) {
        printer.isJammed = false;
        this.logEvent(`Node-${printer.id} fault resolved by admin.`, 'enqueued');
        const elStatus = printer.element.querySelector('.p-status');
        elStatus.textContent = 'Idle - Ready';
        elStatus.className = 'p-status idle';
        this.updatePrinterUI(printer);
        this.clusterEngineLoop();
    }

    refillToner(printer) {
        printer.toner = 100;
        this.logEvent(`Node-${printer.id} toner supply replenished.`, 'enqueued');
        
        if(!printer.isJammed) {
            const elStatus = printer.element.querySelector('.p-status');
            elStatus.textContent = 'Idle - Ready';
            elStatus.className = 'p-status idle';
        }
        
        this.updatePrinterUI(printer);
        this.clusterEngineLoop();
    }

    updatePrinterUI(printer) {
        // Handle Fault Visuals
        if(printer.isJammed || printer.toner === 0) {
            printer.element.classList.add('fault');
        } else {
            printer.element.classList.remove('fault');
        }

        // Handle buttons
        const btnJam = printer.element.querySelector('.fix-jam');
        const btnRefill = printer.element.querySelector('.refill-toner');
        
        btnJam.style.display = printer.isJammed ? 'inline-block' : 'none';
        btnRefill.style.display = printer.toner === 0 ? 'inline-block' : 'none';

        // Update Toner Bar
        const tFill = printer.element.querySelector('.toner-bar .fill');
        const tLabel = printer.element.querySelector('.t-perc');
        
        tFill.style.width = `${printer.toner}%`;
        tLabel.textContent = `${printer.toner}%`;
        
        tFill.className = 'fill';
        if(printer.toner <= 20) tFill.classList.add('low');
        if(printer.toner === 0) tFill.classList.add('empty');
    }

    togglePause(e) {
        this.isPaused = !this.isPaused;
        const btn = e.currentTarget;
        if (this.isPaused) {
            btn.innerHTML = '<i class="fa-solid fa-play"></i> Resume Nodes';
            btn.classList.add('btn-primary');
            this.logEvent("Engine paused algorithmically.", "urgent");
        } else {
            btn.innerHTML = '<i class="fa-solid fa-pause"></i> Halt Operations';
            btn.classList.remove('btn-primary');
            this.logEvent("Engine active.", "enqueued");
        }
    }

    purgeQueue() {
        if(this.queue.length > 0) {
            this.queue = [];
            this.logEvent('CRITICAL: Buffer heavily purged by administrator.', 'error');
            this.updateUI();
        }
    }

    logEvent(message, type) {
        const time = new Date().toLocaleTimeString();
        this.history.unshift({ time, message, type });
        if (this.history.length > 30) this.history.pop();
        this.renderHistory();
    }

    renderHistory() {
        if (this.history.length === 0) return;
        
        this.elHistoryLog.innerHTML = '';
        this.history.forEach(log => {
            const li = document.createElement('li');
            li.className = `log-item ${log.type}`;
            li.innerHTML = `<span class="time">${log.time}</span> <span class="msg">${log.message}</span>`;
            this.elHistoryLog.appendChild(li);
        });
    }

    calcSystemHealth() {
        let health = 100;
        if(this.isPaused) health -= 20;
        if(this.queue.length > 10) health -= 10;
        this.printers.forEach(p => {
            if(p.isJammed) health -= 30;
            if(p.toner === 0) health -= 20;
        });
        return Math.max(0, health);
    }

    updateUI() {
        // Sync Printers on initialization / active edits
        this.printers.forEach(p => this.updatePrinterUI(p));

        // Stats updates
        this.lblStatCount.textContent = this.queue.length;
        this.badgeQueue.textContent = `${this.queue.length} Packets`;
        this.elStatTotalProcessed.textContent = this.totalProcessedPages;
        this.elStatTotalUrgent.textContent = this.totalUrgentJobs;
        
        // System Health
        const sysHealth = this.calcSystemHealth();
        this.elStatHealth.textContent = `${sysHealth}%`;
        if(sysHealth < 50) this.elStatHealth.style.color = "var(--error)";
        else if (sysHealth < 80) this.elStatHealth.style.color = "var(--warning)";
        else this.elStatHealth.style.color = "var(--success)";

        let estSeconds = this.queue.reduce((acc, job) => acc + job.pages, 0);
        this.lblStatTime.textContent = `${estSeconds}s`;

        this.elQueueDisplay.innerHTML = '';
        
        if (this.queue.length === 0) {
            this.elQueueDisplay.innerHTML = '<div class="empty-state">Buffer is empty. Hardware awaiting payload...</div>';
            return;
        }

        // Render queue. Front is index 0.
        this.queue.forEach((job, index) => {
            const div = document.createElement('div');
            div.className = 'q-item';
            
            const isFront = index === 0 ? '<span class="q-front-label">Next for Extraction</span>' : '';
            
            div.innerHTML = `
                ${isFront}
                <div class="q-item-info">
                    <strong>${job.name}</strong>
                    <span>Hash ID: ${job.id} • Vol: ${job.pages} Pages</span>
                </div>
                <div class="q-item-priority ${job.priority === 'urgent' ? 'q-urgent' : 'q-standard'}">
                    ${job.priority}
                </div>
            `;
            this.elQueueDisplay.appendChild(div);
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.NetPrintSys = new PrintQueueCluster();
});
