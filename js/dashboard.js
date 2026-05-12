// --- Estado do Sistema ---
        let sys = { 
            zeta: 0.3, 
            wn: 5.0, 
            time: 0, 
            type: 'rlc_lp',
            inputType: 'step', 
            diagramMode: 'open', // 'open', 'closed'
            tMax: 3.0,
            hasZero: false,
            zeroPos: -2.0,
            lockWd: false,
            targetWd: Math.SQRT2,
            Ts: 0.05,
            markerW: 5.0,
            showBodeMarker: true,
            showBodeAsymptotes: true,
            rootGainMul: 1.0,
            activeOverlay: 'quick',
            phys: {
                r: 3.0,
                l: 1.0,
                c: 0.04,
                b: 3.0,
                j: 1.0,
                k: 25.0
            }
        };

        // Estado do Mouse (Hover Tooltips)
        let mouseState = { splane: null, zplane: null, nyquist: null, time: null, bodemag: null, bodephase: null };
        
        // Interatividade do Mouse (Arrastar Polos e Zeros)
        let isDraggingS = false; let hoverPoleS = false;
        let isDraggingZ = false; let hoverPoleZ = false;
        let isDraggingZeroS = false; let hoverZeroS = false;
        let isDraggingZeroZ = false; let hoverZeroZ = false;

        // Contextos dos Canvas
        const ctxSPlane = document.getElementById('canvas-splane').getContext('2d');
        const ctxZPlane = document.getElementById('canvas-zplane').getContext('2d');
        const ctxNyquist = document.getElementById('canvas-nyquist').getContext('2d');
        const ctxRootLocus = document.getElementById('canvas-root-locus').getContext('2d');
        const ctxTime = document.getElementById('canvas-time').getContext('2d');
        const ctxBodeMag = document.getElementById('canvas-bode-mag').getContext('2d');
        const ctxBodePhase = document.getElementById('canvas-bode-phase').getContext('2d');

        function resizeCanvases() {
            const canvases = [ctxSPlane.canvas, ctxZPlane.canvas, ctxNyquist.canvas, ctxRootLocus.canvas, ctxTime.canvas, ctxBodeMag.canvas, ctxBodePhase.canvas];
            canvases.forEach(c => {
                const rect = c.parentElement.getBoundingClientRect();
                c.width = rect.width; c.height = rect.height;
            });
            drawAll();
        }
        window.addEventListener('resize', resizeCanvases);

        // --- LÃ³gica de InteraÃ§Ã£o ---
        function setPreset(type) {
            document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
            document.getElementById('btn-' + type).classList.add('active');
            sys.lockWd = false;

            switch(type) {
                case 'oscilador': sys.zeta = 0.0; sys.wn = 5.0; break;
                case 'subamortecido': sys.zeta = 0.3; sys.wn = 5.0; sys.tMax = 3.0; break;
                case 'critico': sys.zeta = 1.0; sys.wn = 5.0; sys.tMax = 3.0; break;
                case 'instavel': sys.zeta = -0.1; sys.wn = 5.0; break;
            }
            document.getElementById('slider-zeta').value = sys.zeta;
            document.getElementById('slider-wn').value = sys.wn;
            updateSystem(true);
            sys.time = 0; 
        }

        function setSystemType(type) {
            sys.type = type;
            document.querySelectorAll('.sys-btn').forEach(b => b.classList.remove('active'));
            document.getElementById('btn-sys-' + type).classList.add('active');
            
            // Troca o modo sugerido de diagrama dependendo da fÃ­sica
            if(type === 'motor') {
                sys.diagramMode = 'closed';
                document.getElementById('sel-diagram').value = 'closed';
            } else {
                sys.diagramMode = 'open';
                document.getElementById('sel-diagram').value = 'open';
            }

            updateSystem(true);
        }

        function setInputType(val) {
            sys.inputType = val;
            const sel = document.getElementById('sel-input');
            if(sel) sel.value = val;
            updateSystem(true);
            sys.time = 0;
        }
        
        function setDiagramMode(val) {
            sys.diagramMode = val;
            const sel = document.getElementById('sel-diagram');
            if(sel) sel.value = val;
            updateSystem(true);
        }

        function clamp(value, min, max) {
            return Math.min(max, Math.max(min, value));
        }

        function isRlcType() {
            return sys.type === 'rlc_lp' || sys.type === 'rlc_bp' || sys.type === 'rlc_hp';
        }

        function syncPhysicalFromModal() {
            if(isRlcType()) {
                const l = clamp(Number.isFinite(sys.phys.l) ? sys.phys.l : 1, 0.05, 5);
                sys.phys.l = l;
                sys.phys.c = 1 / (sys.wn * sys.wn * l);
                sys.phys.r = 2 * sys.zeta * sys.wn * l;
            } else {
                const j = clamp(Number.isFinite(sys.phys.j) ? sys.phys.j : 1, 0.05, 5);
                sys.phys.j = j;
                sys.phys.k = sys.wn * sys.wn * j;
                sys.phys.b = 2 * sys.zeta * sys.wn * j;
            }
        }

        function computeModalFromPhysical() {
            if(isRlcType()) {
                sys.phys.l = clamp(parseFloat(sys.phys.l) || 1, 0.05, 5);
                sys.phys.c = clamp(parseFloat(sys.phys.c) || 0.04, 0.001, 5);
                sys.phys.r = parseFloat(sys.phys.r);
                if(!Number.isFinite(sys.phys.r)) sys.phys.r = 3;
                sys.wn = 1 / Math.sqrt(sys.phys.l * sys.phys.c);
                sys.zeta = sys.phys.r / (2 * sys.phys.l * sys.wn);
            } else {
                sys.phys.j = clamp(parseFloat(sys.phys.j) || 1, 0.05, 5);
                sys.phys.k = clamp(parseFloat(sys.phys.k) || 25, 0.01, 1200);
                sys.phys.b = parseFloat(sys.phys.b);
                if(!Number.isFinite(sys.phys.b)) sys.phys.b = 3;
                sys.wn = Math.sqrt(sys.phys.k / sys.phys.j);
                sys.zeta = sys.phys.b / (2 * sys.phys.j * sys.wn);
            }

            const rawWn = sys.wn;
            const rawZeta = sys.zeta;
            sys.wn = clamp(sys.wn, 1, 15);
            sys.zeta = clamp(sys.zeta, -1, 2);
            if(rawWn !== sys.wn || rawZeta !== sys.zeta) syncPhysicalFromModal();
        }

        function setOverlayPanel(panel) {
            sys.activeOverlay = panel;
            document.getElementById('study-panel').classList.remove('closed');
            const titles = {
                quick: ['Controles modais', 'Mude polos, zero e janela de tempo.'],
                plant: ['Componentes fisicos', 'Mude R, L, C ou parametros do motor.'],
                input: ['Entrada e cenarios', 'Troque degrau, rampa, impulso e amostragem.'],
                bode: ['Leitura em frequencia', 'Marque uma frequencia e leia ganho/fase.'],
                map: ['Mapa da materia', 'Resumo vivo das formulas que estao se movendo.']
            };
            document.querySelectorAll('.overlay-page').forEach(p => p.classList.remove('active'));
            document.querySelectorAll('.study-tab').forEach(t => t.classList.remove('active'));
            const page = document.getElementById('panel-' + panel);
            const tab = document.getElementById('tab-' + panel);
            if(page) page.classList.add('active');
            if(tab) tab.classList.add('active');
            document.getElementById('overlay-title').textContent = titles[panel][0];
            document.getElementById('overlay-subtitle').textContent = titles[panel][1];
            syncOverlayValues();
        }

        function toggleOverlayClosed() {
            document.getElementById('study-panel').classList.toggle('closed');
        }

        function setOverlayModal(kind, value) {
            const val = parseFloat(value);
            if(kind === 'zeta') sys.zeta = val;
            if(kind === 'wn') { sys.lockWd = false; sys.wn = val; }
            if(kind === 'zero') {
                sys.zeroPos = Math.abs(val) < 0.1 ? (val >= 0 ? 0.1 : -0.1) : val;
                sys.hasZero = true;
            }
            if(kind === 'tMax') sys.tMax = clamp(val, 0.5, 30);
            if(kind === 'Ts') sys.Ts = clamp(val, 0.005, 0.5);
            updateSystem(true);
        }

        function setOverlayZeroEnabled(checked) {
            sys.hasZero = checked;
            updateSystem(true);
        }

        function setOverlayPhysical(name, value) {
            const val = parseFloat(value);
            if(!Number.isFinite(val)) return;
            sys.lockWd = false;
            sys.phys[name] = val;
            computeModalFromPhysical();
            updateSystem(true, 'physical');
        }

        function setOverlayMarker(logValue) {
            sys.markerW = Math.pow(10, parseFloat(logValue));
            syncOverlayValues();
            drawAll();
        }

        function setOverlayMarkerEnabled(checked) {
            sys.showBodeMarker = checked;
            syncOverlayValues();
            drawAll();
        }

        function setOverlayAsymptotes(checked) {
            sys.showBodeAsymptotes = checked;
            syncOverlayValues();
            drawAll();
        }

        function setRootGain(value) {
            sys.rootGainMul = clamp(parseFloat(value), 0, 4);
            syncOverlayValues();
            drawAll();
        }

        function setValue(id, value) {
            const el = document.getElementById(id);
            if(el) el.value = value;
        }

        function setText(id, value) {
            const el = document.getElementById(id);
            if(el) el.innerHTML = value;
        }

        function setActiveButton(id, active) {
            const el = document.getElementById(id);
            if(el) el.classList.toggle('active', active);
        }

        function getModalParams() {
            const underdamped = Math.abs(sys.zeta) < 1;
            const sigma = sys.zeta * sys.wn;
            const wd = underdamped ? sys.wn * Math.sqrt(1 - sys.zeta * sys.zeta) : 0;
            const realPole = -sigma;
            return { underdamped, sigma, wd, realPole };
        }

        function enforceWdLock() {
            if(!sys.lockWd) return;
            if(Math.abs(sys.zeta) >= 0.98) sys.zeta = sys.zeta < 0 ? -0.98 : 0.98;
            sys.wn = sys.targetWd / Math.sqrt(1 - sys.zeta * sys.zeta);
            if(sys.wn > 15) sys.wn = 15;
        }

        function toggleWdLock(checked) {
            sys.lockWd = checked;
            enforceWdLock();
            updateSystem(true);
        }

        function applyExamWdCase() {
            sys.lockWd = true;
            sys.zeta = 0.30;
            enforceWdLock();
            sys.inputType = 'step';
            sys.type = 'rlc_lp';
            sys.tMax = 12;
            document.getElementById('sel-input').value = 'step';
            document.querySelectorAll('.sys-btn').forEach(b => b.classList.remove('active'));
            document.getElementById('btn-sys-rlc_lp').classList.add('active');
            updateSystem(true);
            sys.time = 0;
        }

        function getPhysicalControlsHtml(kind, b, c) {
            if(kind === 'motor') {
                return `
                    <div class="grid grid-cols-3 gap-2 text-left">
                        <label>B atrito<input id="phys-b" type="number" step="0.05" value="${sys.phys.b.toFixed(2)}" onchange="applyPhysicalParams()" class="w-full mt-1 bg-slate-950 border border-slate-600 rounded px-2 py-1 text-slate-100"></label>
                        <label>J inercia<input id="phys-j" type="number" min="0.05" step="0.01" value="${sys.phys.j.toFixed(2)}" onchange="applyPhysicalParams()" class="w-full mt-1 bg-slate-950 border border-slate-600 rounded px-2 py-1 text-slate-100"></label>
                        <label>K ganho<input id="phys-k" type="number" min="0.01" step="0.1" value="${sys.phys.k.toFixed(2)}" onchange="applyPhysicalParams()" class="w-full mt-1 bg-slate-950 border border-slate-600 rounded px-2 py-1 text-slate-100"></label>
                    </div>
                    <div class="mt-2 text-slate-400">&omega;<sub>n</sub> = &radic;(K/J), &zeta; = B/(2J&omega;<sub>n</sub>)</div>`;
            }
            return `
                <div class="grid grid-cols-3 gap-2 text-left">
                    <label>R (&Omega;)<input id="phys-r" type="number" step="0.05" value="${sys.phys.r.toFixed(2)}" onchange="applyPhysicalParams()" class="w-full mt-1 bg-slate-950 border border-slate-600 rounded px-2 py-1 text-slate-100"></label>
                    <label>L (H)<input id="phys-l" type="number" min="0.05" step="0.01" value="${sys.phys.l.toFixed(2)}" onchange="applyPhysicalParams()" class="w-full mt-1 bg-slate-950 border border-slate-600 rounded px-2 py-1 text-slate-100"></label>
                    <label>C (F)<input id="phys-c" type="number" min="0.001" step="0.001" value="${sys.phys.c.toFixed(3)}" onchange="applyPhysicalParams()" class="w-full mt-1 bg-slate-950 border border-slate-600 rounded px-2 py-1 text-slate-100"></label>
                </div>
                <div class="mt-2 text-slate-400">&omega;<sub>n</sub> = 1/&radic;(LC), &zeta; = R/(2L&omega;<sub>n</sub>)</div>`;
        }

        function applyPhysicalParams() {
            const readPositive = (id, fallback) => {
                const el = document.getElementById(id);
                if(!el) return fallback;
                const val = parseFloat(el.value);
                return Number.isFinite(val) && val > 0 ? val : fallback;
            };

            sys.lockWd = false;

            if(isRlcType()) {
                const rEl = document.getElementById('phys-r');
                const r = rEl ? parseFloat(rEl.value) : sys.phys.r;
                sys.phys.r = Number.isFinite(r) ? r : sys.phys.r;
                sys.phys.l = readPositive('phys-l', sys.phys.l);
                sys.phys.c = readPositive('phys-c', sys.phys.c);
            } else if(sys.type === 'motor') {
                const bEl = document.getElementById('phys-b');
                const b = bEl ? parseFloat(bEl.value) : sys.phys.b;
                sys.phys.b = Number.isFinite(b) ? b : sys.phys.b;
                sys.phys.j = readPositive('phys-j', sys.phys.j);
                sys.phys.k = readPositive('phys-k', sys.phys.k);
            }

            computeModalFromPhysical();
            updateSystem(true, 'physical');
        }

        function updateModalInsight() {
            const panel = document.getElementById('modal-insight');
            if(!panel) return;

            const { underdamped, sigma, wd, realPole } = getModalParams();
            const wn2 = sys.wn * sys.wn;
            const b = 2 * sys.zeta * sys.wn;
            const tau = sigma > 0 ? 1 / sigma : Infinity;
            const ts = sigma > 0 ? 4 / sigma : Infinity;
            const period = wd > 0 ? 2 * Math.PI / wd : Infinity;
            const wdText = underdamped ? wd.toFixed(3) : '0.000';
            const poleText = underdamped
                ? `s = ${realPole.toFixed(3)} &plusmn; j${wdText}`
                : `polos reais, sem &omega;<sub>d</sub>`;
            const lockText = sys.lockWd
                ? `<span class="text-cyan-300 font-bold">Travado:</span> &omega;<sub>d</sub> = ${sys.targetWd.toFixed(3)} rad/s`
                : `<span class="text-slate-400">Livre:</span> ajuste &zeta; e &omega;<sub>n</sub> separadamente`;

            panel.innerHTML = `
                <div class="flex justify-between gap-3 mb-2">
                    <span class="font-bold text-cyan-300">Leitura dos polos</span>
                    <span>${lockText}</span>
                </div>
                <div class="grid grid-cols-2 gap-x-4 gap-y-1">
                    <span>&sigma; = &zeta;&omega;<sub>n</sub></span><strong class="text-pink-300 text-right">${sigma.toFixed(3)}</strong>
                    <span>&omega;<sub>d</sub> = &omega;<sub>n</sub>&radic;(1-&zeta;&sup2;)</span><strong class="text-cyan-300 text-right">${wdText}</strong>
                    <span>Polos</span><strong class="text-yellow-300 text-right">${poleText}</strong>
                    <span>Denominador</span><strong class="text-slate-100 text-right">s&sup2; + ${b.toFixed(2)}s + ${wn2.toFixed(2)}</strong>
                    <span>Periodo da oscilacao</span><strong class="text-cyan-300 text-right">${isFinite(period) ? period.toFixed(2) + ' s' : 'N/A'}</strong>
                    <span>Envelope 2%</span><strong class="text-emerald-300 text-right">${isFinite(ts) ? ts.toFixed(2) + ' s' : '&infin;'}</strong>
                </div>
                <p class="mt-2 text-slate-400">
                    No plano S, a altura do polo e &omega;<sub>d</sub>. A distancia ate o eixo imaginario e &sigma;: quanto maior, mais rapido o envelope exponencial apaga a oscilacao.
                </p>`;
        }

        function getFrequencyResponse(omega) {
            const z = sys.zeta; const wn = sys.wn;
            const denReal = wn * wn - omega * omega;
            const denImag = 2 * z * wn * omega;
            const denMagSq = denReal * denReal + denImag * denImag;
            let numReal = wn * wn;
            let numImag = 0;

            if(sys.type === 'rlc_bp') {
                numReal = 0;
                numImag = 2 * z * wn * omega;
            } else if(sys.type === 'rlc_hp') {
                numReal = -omega * omega;
                numImag = 0;
            }

            if(sys.hasZero) {
                const zFactorR = 1;
                const zFactorI = -omega / sys.zeroPos;
                const tempReal = numReal * zFactorR - numImag * zFactorI;
                const tempImag = numReal * zFactorI + numImag * zFactorR;
                numReal = tempReal;
                numImag = tempImag;
            }

            const real = (numReal * denReal + numImag * denImag) / denMagSq;
            const imag = (numImag * denReal - numReal * denImag) / denMagSq;
            const mag = Math.sqrt(real * real + imag * imag);
            const db = 20 * Math.log10(Math.max(mag, 1e-12));
            const phase = Math.atan2(imag, real) * 180 / Math.PI;
            return { real, imag, mag, db, phase };
        }

        function getBodeSummary() {
            let peakDb = -Infinity; let peakW = 0; let bw = null;
            let prevDb = null; let prevW = null;
            const low = -1, high = 2, steps = 900;

            for(let i=0; i<=steps; i++) {
                const lw = low + (high - low) * i / steps;
                const omega = Math.pow(10, lw);
                const fr = getFrequencyResponse(omega);
                if(fr.db > peakDb) { peakDb = fr.db; peakW = omega; }

                const crossesLowpass = (sys.type === 'rlc_lp' || sys.type === 'motor') && prevDb !== null && prevDb >= -3 && fr.db < -3;
                const crossesHighpass = sys.type === 'rlc_hp' && prevDb !== null && prevDb <= -3 && fr.db > -3;
                const crossesBand = sys.type === 'rlc_bp' && prevDb !== null && prevDb <= -3 && fr.db > -3;
                if(bw === null && (crossesLowpass || crossesHighpass || crossesBand)) {
                    bw = (prevW + omega) / 2;
                }
                prevDb = fr.db;
                prevW = omega;
            }

            return { peakDb, peakW, bw };
        }

        function getPerformanceSummary() {
            const { underdamped, sigma, wd } = getModalParams();
            const mp = underdamped && sys.zeta > 0
                ? Math.exp((-sys.zeta * Math.PI) / Math.sqrt(1 - sys.zeta * sys.zeta)) * 100
                : 0;
            const tp = wd > 0 ? Math.PI / wd : Infinity;
            const trApprox = sys.wn > 0 ? (1.8 / sys.wn) : Infinity;
            const ts = sigma > 0 ? 4 / sigma : Infinity;
            const essRamp = sys.zeta > 0 ? (2 * sys.zeta / sys.wn) : Infinity;
            return { mp, tp, trApprox, ts, essRamp };
        }

        function formatFinite(value, digits = 2, suffix = '') {
            return Number.isFinite(value) ? value.toFixed(digits) + suffix : '&infin;';
        }

        function updateConceptMap() {
            const map = document.getElementById('concept-map');
            const overlay = document.getElementById('ov-concept-readout');
            const { sigma, wd, realPole, underdamped } = getModalParams();
            const perf = getPerformanceSummary();
            const bode = getBodeSummary();
            const b = 2 * sys.zeta * sys.wn;
            const c = sys.wn * sys.wn;
            const stable = sys.zeta > 0 && c > 0;
            const routh = stable ? '1a coluna positiva: estavel' : (sys.zeta === 0 ? 'marginal: polos no eixo j&omega;' : 'instavel: polo no semiplano direito');
            const plantText = isRlcType()
                ? `R=${sys.phys.r.toFixed(2)}, L=${sys.phys.l.toFixed(2)}, C=${sys.phys.c.toFixed(3)}`
                : `B=${sys.phys.b.toFixed(2)}, J=${sys.phys.j.toFixed(2)}, K=${sys.phys.k.toFixed(2)}`;
            const poleText = underdamped ? `${realPole.toFixed(2)} &plusmn; j${wd.toFixed(2)}` : 'polos reais';

            const cards = [
                ['Componentes', plantText, isRlcType() ? '&omega;<sub>n</sub>=1/&radic;(LC), &zeta;=R/(2L&omega;<sub>n</sub>)' : '&omega;<sub>n</sub>=&radic;(K/J), &zeta;=B/(2J&omega;<sub>n</sub>)'],
                ['Equacao', `s&sup2; + ${b.toFixed(2)}s + ${c.toFixed(2)}`, `coef. de s = 2&zeta;&omega;<sub>n</sub>`],
                ['Polos', poleText, `&sigma;=${sigma.toFixed(2)}, &omega;<sub>d</sub>=${wd.toFixed(2)}`],
                ['Tempo', `Mp=${perf.mp.toFixed(1)}%, ts=${formatFinite(perf.ts, 2, 's')}`, `tp=${formatFinite(perf.tp, 2, 's')}, erro rampa=${formatFinite(perf.essRamp, 2)}`],
                ['Frequencia', `pico=${bode.peakDb.toFixed(1)} dB em ${bode.peakW.toFixed(2)} rad/s`, `BW=${bode.bw ? bode.bw.toFixed(2) + ' rad/s' : 'N/A'}; ${routh}`]
            ];

            const html = cards.map(([title, main, sub]) => `
                <div class="concept-pill">
                    <div class="text-slate-400 mb-1">${title}</div>
                    <strong>${main}</strong>
                    <div class="mt-1 text-slate-500">${sub}</div>
                </div>`).join('');

            if(map) map.innerHTML = html;
            if(overlay) overlay.innerHTML = html;
        }

        function updateBodeReadout() {
            const fr = getFrequencyResponse(sys.markerW);
            const bode = getBodeSummary();
            setText('ov-bode-readout', `
                <div class="grid grid-cols-2 gap-x-3 gap-y-1">
                    <span>&omega; marcada</span><strong class="text-right text-cyan-300">${sys.markerW.toFixed(2)} rad/s</strong>
                    <span>|G(j&omega;)|</span><strong class="text-right text-yellow-300">${fr.db.toFixed(2)} dB</strong>
                    <span>Fase</span><strong class="text-right text-purple-300">${fr.phase.toFixed(1)}&deg;</strong>
                    <span>Pico numerico</span><strong class="text-right text-amber-300">${bode.peakDb.toFixed(1)} dB</strong>
                    <span>Banda -3dB</span><strong class="text-right text-red-300">${bode.bw ? bode.bw.toFixed(2) + ' rad/s' : 'N/A'}</strong>
                </div>`);
        }

        function syncOverlayValues() {
            setValue('ov-zeta', sys.zeta.toFixed(2));
            setText('ov-zeta-val', sys.zeta.toFixed(2));
            setValue('ov-wn', sys.wn.toFixed(1));
            setText('ov-wn-val', sys.wn.toFixed(1));
            const lock = document.getElementById('ov-lock-wd');
            if(lock) lock.checked = sys.lockWd;
            const wnSlider = document.getElementById('ov-wn');
            if(wnSlider) {
                wnSlider.disabled = sys.lockWd;
                wnSlider.classList.toggle('opacity-50', sys.lockWd);
            }
            const zeroEnabled = document.getElementById('ov-zero-enabled');
            if(zeroEnabled) zeroEnabled.checked = sys.hasZero;
            setValue('ov-zero', sys.zeroPos.toFixed(1));
            setText('ov-zero-val', sys.zeroPos.toFixed(1));
            const zeroSlider = document.getElementById('ov-zero');
            if(zeroSlider) {
                zeroSlider.disabled = !sys.hasZero;
                zeroSlider.classList.toggle('opacity-50', !sys.hasZero);
            }
            setValue('ov-tmax', sys.tMax.toFixed(1));
            setText('ov-tmax-val', sys.tMax.toFixed(1) + ' s');
            setValue('ov-rootgain', sys.rootGainMul.toFixed(2));
            setValue('slider-rootgain', sys.rootGainMul.toFixed(2));
            setText('ov-rootgain-val', sys.rootGainMul.toFixed(2) + 'x');
            setText('val-rootgain', sys.rootGainMul.toFixed(2) + 'x');
            setValue('ov-ts', sys.Ts.toFixed(3));
            setText('ov-ts-val', sys.Ts.toFixed(3) + ' s');

            setValue('ov-r', clamp(sys.phys.r, 0.01, 20));
            setText('ov-r-val', sys.phys.r.toFixed(2));
            setValue('ov-l', clamp(sys.phys.l, 0.05, 5));
            setText('ov-l-val', sys.phys.l.toFixed(2));
            setValue('ov-c', clamp(sys.phys.c, 0.001, 5));
            setText('ov-c-val', sys.phys.c.toFixed(3));
            setValue('ov-b', clamp(sys.phys.b, 0.01, 20));
            setText('ov-b-val', sys.phys.b.toFixed(2));
            setValue('ov-j', clamp(sys.phys.j, 0.05, 5));
            setText('ov-j-val', sys.phys.j.toFixed(2));
            setValue('ov-k', clamp(sys.phys.k, 0.1, 1200));
            setText('ov-k-val', sys.phys.k.toFixed(1));

            const rlcBox = document.getElementById('ov-rlc-controls');
            const motorBox = document.getElementById('ov-motor-controls');
            if(rlcBox && motorBox) {
                rlcBox.classList.toggle('hidden', !isRlcType());
                motorBox.classList.toggle('hidden', isRlcType());
            }

            ['rlc_lp','rlc_bp','rlc_hp','motor'].forEach(type => setActiveButton('ov-type-' + type, sys.type === type));
            ['step','ramp','impulse'].forEach(type => setActiveButton('ov-input-' + type, sys.inputType === type));
            ['open','closed'].forEach(type => setActiveButton('ov-diagram-' + type, sys.diagramMode === type));

            const markerLog = Math.log10(sys.markerW);
            setValue('ov-marker', clamp(markerLog, -1, 2));
            setText('ov-marker-val', sys.markerW.toFixed(2) + ' rad/s');
            const markerEnabled = document.getElementById('ov-marker-enabled');
            if(markerEnabled) markerEnabled.checked = sys.showBodeMarker;
            const asymptotes = document.getElementById('ov-asymptotes');
            if(asymptotes) asymptotes.checked = sys.showBodeAsymptotes;

            setText('ov-rlc-equation', `Normalizado: y'' + ${(2*sys.zeta*sys.wn).toFixed(2)}y' + ${(sys.wn*sys.wn).toFixed(2)}y = entrada. Ao mexer em C, &omega;<sub>n</sub> e &zeta; mudam juntos.`);
            setText('ov-motor-equation', `Normalizado: &theta;'' + ${(2*sys.zeta*sys.wn).toFixed(2)}&theta;' + ${(sys.wn*sys.wn).toFixed(2)}&theta; = entrada.`);
            updateBodeReadout();
            updateConceptMap();
        }

        function updateSystem(fromCode = false, source = 'math') {
            if(!fromCode) {
                sys.zeta = parseFloat(document.getElementById('slider-zeta').value);
                sys.wn = parseFloat(document.getElementById('slider-wn').value);
                sys.lockWd = document.getElementById('chk-lock-wd').checked;
                sys.hasZero = document.getElementById('chk-zero').checked;
                let zVal = parseFloat(document.getElementById('slider-zero').value);
                if(Math.abs(zVal) < 0.1) zVal = zVal >= 0 ? 0.1 : -0.1; 
                sys.zeroPos = zVal;
                enforceWdLock();
                if(source !== 'physical') syncPhysicalFromModal();
            } else {
                enforceWdLock();
                if(source !== 'physical') syncPhysicalFromModal();
                document.getElementById('slider-zeta').value = sys.zeta.toFixed(2);
                document.getElementById('slider-wn').value = sys.wn.toFixed(1);
                document.getElementById('chk-lock-wd').checked = sys.lockWd;
                document.getElementById('chk-zero').checked = sys.hasZero;
                document.getElementById('slider-zero').value = sys.zeroPos.toFixed(1);
            }
            
            document.getElementById('slider-zero').disabled = !sys.hasZero;
            document.getElementById('slider-zero').classList.toggle('opacity-50', !sys.hasZero);
            document.getElementById('slider-wn').disabled = sys.lockWd;
            document.getElementById('slider-wn').classList.toggle('opacity-50', sys.lockWd);

            document.getElementById('val-zeta').textContent = sys.zeta.toFixed(2);
            document.getElementById('val-wn').textContent = sys.wn.toFixed(1);
            document.getElementById('val-zero').textContent = sys.zeroPos.toFixed(1);
            
            const b = 2 * sys.zeta * sys.wn;
            const c = sys.wn * sys.wn;
            
            let numText = ""; let svgHtml = ""; let paramsHtml = ""; let edoText = "";

            let uText = "u(t)"; let uValTxt = "";
            if(sys.inputType === 'step') { uText = "u(t)"; uValTxt = "Degrau = 1"; }
            if(sys.inputType === 'ramp') { uText = "r(t)"; uValTxt = "Rampa = t"; }
            if(sys.inputType === 'impulse') { uText = "Î´(t)"; uValTxt = "Impulso = Î´(t)"; }
            document.getElementById('txt-input-type').textContent = uValTxt;

            let pdText = sys.hasZero ? `[${uText} - ${uText}'/${sys.zeroPos.toFixed(1)}]` : uText;

            if (sys.type === 'rlc_lp') {
                numText = sys.hasZero ? `${c.toFixed(1)}(1 - s/${sys.zeroPos.toFixed(1)})` : c.toFixed(1); 
                svgHtml = getRlcSvg('lp');
                paramsHtml = getPhysicalControlsHtml('rlc', b, c);
                edoText = `y''(t) + ${b.toFixed(1)} y'(t) + ${c.toFixed(1)} y(t) = ${c.toFixed(1)} ${pdText}`;
            } 
            else if (sys.type === 'rlc_bp') {
                numText = sys.hasZero ? `${b.toFixed(1)}s(1 - s/${sys.zeroPos.toFixed(1)})` : b.toFixed(1) + "s"; 
                svgHtml = getRlcSvg('bp');
                paramsHtml = getPhysicalControlsHtml('rlc', b, c);
                edoText = `y''(t) + ${b.toFixed(1)} y'(t) + ${c.toFixed(1)} y(t) = ${b.toFixed(1)} ${pdText}'`;
            }
            else if (sys.type === 'rlc_hp') {
                numText = sys.hasZero ? `s&sup2;(1 - s/${sys.zeroPos.toFixed(1)})` : "s&sup2;"; 
                svgHtml = getRlcSvg('hp');
                paramsHtml = getPhysicalControlsHtml('rlc', b, c);
                edoText = `y''(t) + ${b.toFixed(1)} y'(t) + ${c.toFixed(1)} y(t) = ${pdText}''`;
            }
            else if (sys.type === 'motor') {
                numText = sys.hasZero ? `${c.toFixed(1)}(1 - s/${sys.zeroPos.toFixed(1)})` : c.toFixed(1); 
                svgHtml = getMotorSvg();
                paramsHtml = getPhysicalControlsHtml('motor', b, c);
                let inTxt = sys.inputType === 'ramp' ? '&theta;_{ref}(t)' : 'u(t)';
                let pdInTxt = sys.hasZero ? `[${inTxt} - ${inTxt}'/${sys.zeroPos.toFixed(1)}]` : inTxt;
                edoText = `&theta;''(t) + ${b.toFixed(1)} &theta;'(t) + ${c.toFixed(1)} &theta;(t) = ${c.toFixed(1)} ${pdInTxt}`;
            }
            
            document.getElementById('eq-edo').innerHTML = edoText;
            document.getElementById('eq-num').innerHTML = numText;
            document.getElementById('eq-b').textContent = b.toFixed(1);
            document.getElementById('eq-c').textContent = c.toFixed(1);
            document.getElementById('svg-container').innerHTML = svgHtml;
            document.getElementById('phys-params').innerHTML = paramsHtml;
            updateModalInsight();
            syncOverlayValues();

            const stabEl = document.getElementById('txt-estabilidade');
            if(sys.zeta < 0) { stabEl.textContent = 'INSTÃVEL'; stabEl.className = 'text-xs px-2 py-1 bg-red-900 text-red-300 rounded font-bold ml-2'; }
            else if(sys.zeta === 0) { stabEl.textContent = 'MARGINAL'; stabEl.className = 'text-xs px-2 py-1 bg-yellow-900 text-yellow-300 rounded font-bold ml-2'; }
            else { stabEl.textContent = 'ESTÃVEL'; stabEl.className = 'text-xs px-2 py-1 bg-emerald-900 text-emerald-300 rounded font-bold ml-2'; }

            updateBlockDiagram(); // NOVO: Redesenha o Diagrama de Blocos
            drawAll();
        }

        // --- NOVO: GERADOR DE DIAGRAMA DE BLOCOS ---
        function updateBlockDiagram() {
            const container = document.getElementById('block-diagram-svg');
            const desc = document.getElementById('txt-diagram-desc');
            const b = 2 * sys.zeta * sys.wn;
            const c = sys.wn * sys.wn;
            const z0 = sys.zeroPos;

            let numFwd = ""; let denFwd = "";
            let baseDen = `s&sup2; + ${b.toFixed(1)}s + ${c.toFixed(1)}`;

            if (sys.diagramMode === 'open') {
                desc.innerHTML = `O comportamento mostrado nos grÃ¡ficos vem de uma <strong>Malha Aberta Direta</strong>. O sistema filtra a entrada sozinho. Erros na saÃ­da sÃ£o ignorados.`;
                
                // Em malha aberta, G_fwd Ã© o prÃ³prio G(s)
                numFwd = document.getElementById('eq-num').innerText;
                denFwd = baseDen;

                container.innerHTML = `
                <svg viewBox="0 0 600 120" class="w-full h-full text-slate-300 font-sans">
                    <!-- Seta U(s) -->
                    <line x1="100" y1="60" x2="200" y2="60" stroke="#38bdf8" stroke-width="2" marker-end="url(#arrow)"/>
                    <text x="150" y="50" fill="#38bdf8" text-anchor="middle" font-weight="bold">U(s)</text>

                    <!-- Bloco G(s) -->
                    <rect x="200" y="15" width="200" height="90" fill="#1e293b" stroke="#3b82f6" stroke-width="2" rx="8"/>
                    <text x="300" y="45" fill="#f8fafc" text-anchor="middle" font-weight="bold" font-style="italic" font-size="18">${numFwd}</text>
                    <line x1="220" y1="58" x2="380" y2="58" stroke="#64748b" stroke-width="1"/>
                    <text x="300" y="80" fill="#f8fafc" text-anchor="middle" font-weight="bold" font-style="italic" font-size="18">${denFwd.replace('&sup2;', 'Â²')}</text>

                    <!-- Seta Y(s) -->
                    <line x1="400" y1="60" x2="500" y2="60" stroke="#facc15" stroke-width="2" marker-end="url(#arrow)"/>
                    <text x="450" y="50" fill="#facc15" text-anchor="middle" font-weight="bold">Y(s)</text>

                    <defs>
                        <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
                            <path d="M0,1 L0,7 L7,4 z" fill="currentColor" />
                        </marker>
                    </defs>
                </svg>`;

            } else {
                desc.innerHTML = `O comportamento mostrado nos grÃ¡ficos Ã© obtido forÃ§ando o sistema atravÃ©s de uma <strong>Malha Fechada (RealimentaÃ§Ã£o Negativa)</strong>. A matemÃ¡tica reverteu a malha direta para descobrir como era a planta original isolada! Note o <strong>Integrador 's'</strong> aparecendo!`;
                
                // Em malha fechada, G_fwd = G / (1 - G) -> N / (D - N)
                if (sys.type === 'rlc_lp' || sys.type === 'motor') {
                    numFwd = sys.hasZero ? `${c.toFixed(1)}(1 - s/${z0.toFixed(1)})` : c.toFixed(1);
                    let b_eff = sys.hasZero ? (b + c/z0) : b;
                    denFwd = `s(s + ${b_eff.toFixed(1)})`; // Mostra lindamente o integrador s isolado
                } else if (sys.type === 'rlc_bp') {
                    numFwd = sys.hasZero ? `${b.toFixed(1)}s(1 - s/${z0.toFixed(1)})` : `${b.toFixed(1)}s`;
                    let s2_coeff = sys.hasZero ? (1 + b/z0) : 1;
                    denFwd = `${s2_coeff.toFixed(1)}sÂ² + ${c.toFixed(1)}`; // Oscilador nÃ£o amortecido!
                } else if (sys.type === 'rlc_hp') {
                    numFwd = sys.hasZero ? `sÂ²(1 - s/${z0.toFixed(1)})` : `sÂ²`;
                    denFwd = sys.hasZero ? `(ExpressÃ£o AlgÃ©brica Longa)` : `${b.toFixed(1)}s + ${c.toFixed(1)}`; 
                }

                container.innerHTML = `
                <svg viewBox="0 0 600 140" class="w-full h-full text-slate-300 font-sans">
                    <!-- R(s) to Sum -->
                    <line x1="50" y1="50" x2="130" y2="50" stroke="#38bdf8" stroke-width="2" marker-end="url(#arrow)"/>
                    <text x="90" y="40" fill="#38bdf8" text-anchor="middle" font-weight="bold">R(s)</text>

                    <!-- Sum Circle -->
                    <circle cx="150" cy="50" r="16" fill="#1e293b" stroke="#f472b6" stroke-width="2"/>
                    <text x="140" y="44" fill="#f472b6" font-size="14" font-weight="bold">+</text>
                    <text x="156" y="65" fill="#f472b6" font-size="14" font-weight="bold">-</text>

                    <!-- Sum to Block -->
                    <line x1="166" y1="50" x2="230" y2="50" stroke="#a855f7" stroke-width="2" marker-end="url(#arrow)"/>
                    <text x="195" y="40" fill="#a855f7" text-anchor="middle" font-weight="bold">E(s)</text>

                    <!-- Forward Block G_fwd -->
                    <rect x="230" y="10" width="220" height="80" fill="#1e293b" stroke="#3b82f6" stroke-width="2" rx="8"/>
                    <text x="340" y="40" fill="#f8fafc" text-anchor="middle" font-weight="bold" font-style="italic" font-size="16">${numFwd}</text>
                    <line x1="240" y1="50" x2="440" y2="50" stroke="#64748b" stroke-width="1"/>
                    <text x="340" y="70" fill="#f8fafc" text-anchor="middle" font-weight="bold" font-style="italic" font-size="16">${denFwd}</text>

                    <!-- Block to Y(s) -->
                    <line x1="450" y1="50" x2="550" y2="50" stroke="#facc15" stroke-width="2" marker-end="url(#arrow)"/>
                    <text x="510" y="40" fill="#facc15" text-anchor="middle" font-weight="bold">Y(s)</text>

                    <!-- Feedback Loop -->
                    <line x1="480" y1="50" x2="480" y2="120" stroke="#94a3b8" stroke-width="2"/>
                    <line x1="480" y1="120" x2="150" y2="120" stroke="#94a3b8" stroke-width="2"/>
                    <line x1="150" y1="120" x2="150" y2="72" stroke="#94a3b8" stroke-width="2" marker-end="url(#arrow-gray)"/>

                    <defs>
                        <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
                            <path d="M0,1 L0,7 L7,4 z" fill="currentColor" />
                        </marker>
                        <marker id="arrow-gray" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
                            <path d="M0,1 L0,7 L7,4 z" fill="#94a3b8" />
                        </marker>
                    </defs>
                </svg>`;
            }
        }

        // --- SVGs Fisicos---
        function getRlcSvg(mode) {
            const isLp = mode === 'lp'; const isBp = mode === 'bp'; const isHp = mode === 'hp';
            return `<svg viewBox="0 0 200 100" class="h-full max-w-[200px] text-slate-400">
                <circle cx="20" cy="50" r="12" fill="none" stroke="currentColor" stroke-width="2"/>
                <path d="M14 50 Q20 42 26 50" fill="none" stroke="currentColor" stroke-width="2"/>
                <line x1="20" y1="38" x2="20" y2="20" stroke="currentColor" stroke-width="2"/>
                <line x1="20" y1="20" x2="50" y2="20" stroke="currentColor" stroke-width="2"/>
                <path d="M50 20 L55 12 L65 28 L75 12 L85 28 L90 20 L100 20" fill="none" stroke="${isBp ? '#a855f7' : '#475569'}" stroke-width="${isBp ? '3' : '2'}"/>
                <line x1="100" y1="20" x2="110" y2="20" stroke="currentColor" stroke-width="2"/>
                <path d="M110 20 C110 8, 122 8, 122 20 C122 8, 134 8, 134 20 C134 8, 146 8, 146 20" fill="none" stroke="${isHp ? '#facc15' : '#475569'}" stroke-width="${isHp ? '3' : '2'}"/>
                <line x1="146" y1="20" x2="170" y2="20" stroke="currentColor" stroke-width="2"/>
                <line x1="170" y1="20" x2="170" y2="40" stroke="currentColor" stroke-width="2"/>
                <line x1="155" y1="40" x2="185" y2="40" stroke="${isLp ? '#38bdf8' : '#475569'}" stroke-width="${isLp ? '3' : '2'}"/>
                <line x1="155" y1="50" x2="185" y2="50" stroke="${isLp ? '#38bdf8' : '#475569'}" stroke-width="${isLp ? '3' : '2'}"/>
                <line x1="170" y1="50" x2="170" y2="80" stroke="currentColor" stroke-width="2"/>
                <line x1="170" y1="80" x2="20" y2="80" stroke="currentColor" stroke-width="2"/>
                <line x1="20" y1="80" x2="20" y2="62" stroke="currentColor" stroke-width="2"/>
                <text x="75" y="45" fill="${isBp ? '#a855f7' : '#94a3b8'}" font-size="12" text-anchor="middle">R${isBp ? ' (SaÃ­da)' : ''}</text>
                <text x="128" y="45" fill="${isHp ? '#facc15' : '#94a3b8'}" font-size="12" text-anchor="middle">L${isHp ? ' (SaÃ­da)' : ''}</text>
                <text x="195" y="48" fill="${isLp ? '#38bdf8' : '#94a3b8'}" font-size="12" text-anchor="middle">C${isLp ? ' (SaÃ­da)' : ''}</text>
            </svg>`;
        }
        function getMotorSvg() {
            return `<svg viewBox="0 0 200 100" class="h-full max-w-[200px] text-slate-400">
                <rect x="30" y="60" width="40" height="20" fill="#475569" stroke="#94a3b8"/>
                <circle cx="50" cy="50" r="25" fill="#334155" stroke="#cbd5e1" stroke-width="2"/>
                <text x="50" y="54" fill="#fff" font-size="12" text-anchor="middle" font-weight="bold">M</text>
                <line x1="75" y1="50" x2="120" y2="50" stroke="#f472b6" stroke-width="4" stroke-dasharray="2,2"/>
                <text x="95" y="40" fill="#f472b6" font-size="10" text-anchor="middle">InÃ©rcia+Atrito</text>
                <path d="M130 20 Q160 50 130 80" fill="none" stroke="#38bdf8" stroke-width="4"/>
                <circle cx="140" cy="50" r="4" fill="#facc15"/>
            </svg>`;
        }

        // --- Utils Desenhistas (Hover e Arrows) ---
        function drawCrosshair(ctx, x, y, text1, text2, color='#fcd34d') {
            ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash([2,2]);
            ctx.moveTo(x, 0); ctx.lineTo(x, ctx.canvas.height);
            ctx.moveTo(0, y); ctx.lineTo(ctx.canvas.width, y);
            ctx.stroke(); ctx.setLineDash([]);
            
            ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
            ctx.fillRect(x + 5, y + 5, 130, 35);
            ctx.strokeStyle = color; ctx.strokeRect(x + 5, y + 5, 130, 35);
            
            ctx.fillStyle = '#f8fafc'; ctx.font = '11px sans-serif';
            ctx.fillText(text1, x + 10, y + 18);
            ctx.fillText(text2, x + 10, y + 32);
        }

        function drawArrow(ctx, x1, y1, x2, y2, color, text) {
            const headlen = 8;
            const dx = x2 - x1; const dy = y2 - y1;
            const angle = Math.atan2(dy, dx);
            ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 2;
            ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
            ctx.lineTo(x2 - headlen * Math.cos(angle - Math.PI / 6), y2 - headlen * Math.sin(angle - Math.PI / 6));
            ctx.moveTo(x2, y2);
            ctx.lineTo(x2 - headlen * Math.cos(angle + Math.PI / 6), y2 - headlen * Math.sin(angle + Math.PI / 6));
            ctx.stroke();
            if(text) {
                ctx.fillStyle = color; ctx.font = 'bold 12px sans-serif';
                ctx.fillText(text, x1 + 10, y1 + dy/2 + 4);
            }
        }

        // --- ComputaÃ§Ã£o MatemÃ¡tica ---
        function getAnalyticalStepY(t, z, w, isBp, isHp) {
            let y = 0;
            if (z < 1) {
                const wd = w * Math.sqrt(Math.abs(1 - z*z)); const sigma = z * w;
                if (isBp) y = (2 * sigma / wd) * Math.exp(-sigma * t) * Math.sin(wd * t);
                else if (isHp) y = Math.exp(-sigma * t) * (Math.cos(wd * t) - (sigma / wd) * Math.sin(wd * t));
                else {
                    const phi = Math.atan2(Math.sqrt(Math.abs(1-z*z)), z); 
                    y = 1 - (Math.exp(-sigma * t) / Math.sqrt(Math.abs(1 - z*z))) * Math.sin(wd * t + phi);
                }
            } 
            else if (z === 1) {
                if (isBp) y = 2 * w * t * Math.exp(-w * t); 
                else if (isHp) y = Math.exp(-w * t) * (1 - w * t);
                else y = 1 - Math.exp(-w * t) * (1 + w * t);
            } 
            else {
                const root = Math.sqrt(z*z - 1); const p1 = w * (-z + root); const p2 = w * (-z - root);
                if (isBp) y = (2 * z * w / (p1 - p2)) * (Math.exp(p1 * t) - Math.exp(p2 * t));
                else if (isHp) y = (p1 * Math.exp(p1 * t) - p2 * Math.exp(p2 * t)) / (p1 - p2);
                else y = 1 + (p2 * Math.exp(p1 * t) - p1 * Math.exp(p2 * t)) / (p1 - p2);
            }
            return y;
        }

        function computeStepResponse(tMax, steps) {
            const data = []; const dt = tMax / steps;
            const z = sys.zeta; const w = sys.wn; 
            const isBp = (sys.type === 'rlc_bp'); const isHp = (sys.type === 'rlc_hp');
            
            let integralAcc = 0; let prev_y_base = 0;

            for(let i=0; i<=steps; i++) {
                const t = i * dt; let y_base = 0;
                let stepY = getAnalyticalStepY(t, z, w, isBp, isHp);

                if (sys.inputType === 'step') { y_base = stepY; } 
                else if (sys.inputType === 'ramp') {
                    if (i > 0) integralAcc += (stepY + getAnalyticalStepY(t-dt, z, w, isBp, isHp))/2 * dt;
                    y_base = integralAcc;
                } 
                else if (sys.inputType === 'impulse') {
                    if (i === 0) { if (isHp) y_base = w*w; else if (isBp) y_base = 2*z*w; else y_base = 0; } 
                    else y_base = (stepY - getAnalyticalStepY(t-dt, z, w, isBp, isHp)) / dt;
                }

                // MÃ¡gica do Zero
                let y_final = y_base;
                if (sys.hasZero) {
                    let dy = i > 0 ? (y_base - prev_y_base) / dt : 0;
                    y_final = y_base - (1 / sys.zeroPos) * dy;
                }
                prev_y_base = y_base;

                if(y_final > tMax*10) y_final = tMax*10; if(y_final < -tMax*10) y_final = -tMax*10; 
                data.push({t, y: y_final});
            }
            return data;
        }

        function drawLogGrid(ctx, mapX, logMin, logMax, h, padY) {
            ctx.beginPath(); ctx.strokeStyle = 'rgba(51, 65, 85, 0.4)'; ctx.lineWidth = 1;
            for(let p = Math.floor(logMin); p <= Math.ceil(logMax); p++) {
                for(let d = 2; d < 10; d++) {
                    let lw = Math.log10(d * Math.pow(10, p));
                    if(lw >= logMin && lw <= logMax) { ctx.moveTo(mapX(lw), padY); ctx.lineTo(mapX(lw), h - padY); }
                }
            }
            ctx.stroke();
            ctx.beginPath(); ctx.strokeStyle = 'rgba(71, 85, 105, 0.8)'; 
            for(let p = Math.floor(logMin); p <= Math.ceil(logMax); p++) {
                 if(p >= logMin && p <= logMax) { ctx.moveTo(mapX(p), padY); ctx.lineTo(mapX(p), h - padY); }
            }
            ctx.stroke();
            ctx.fillStyle = '#94a3b8'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
            for(let p = Math.floor(logMin); p <= Math.ceil(logMax); p++) {
                 if(p >= logMin && p <= logMax) { ctx.fillText(`10^${p}`, mapX(p), h - padY + 12); }
            }
            ctx.textAlign = 'left';
        }

        // --- GrÃ¡ficos EspecÃ­ficos ---

        function drawSPlane() {
            const ctx = ctxSPlane; const w = ctx.canvas.width; const h = ctx.canvas.height;
            const cx = w * 0.7; const cy = h / 2; const scale = Math.min(w, h) * 0.4 / 15; 
            
            ctx.clearRect(0,0,w,h);
            ctx.fillStyle = 'rgba(16, 185, 129, 0.05)'; ctx.fillRect(0, 0, cx, h);
            ctx.fillStyle = 'rgba(239, 68, 68, 0.05)'; ctx.fillRect(cx, 0, w-cx, h);

            ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1; ctx.beginPath();
            ctx.moveTo(0,cy); ctx.lineTo(w,cy); ctx.moveTo(cx,0); ctx.lineTo(cx,h); ctx.stroke();

            // Root Locus
            const b = 2 * sys.zeta * sys.wn; const meetPoint = cx - (b / 2) * scale;
            ctx.beginPath(); ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)'; ctx.lineWidth = 3;
            if(meetPoint < cx) {
                ctx.moveTo(cx, cy); ctx.lineTo(meetPoint, cy); ctx.moveTo(0, cy); ctx.lineTo(meetPoint, cy);
                ctx.moveTo(meetPoint, 0); ctx.lineTo(meetPoint, h);
            }
            ctx.stroke();

            // Polos
            const z = sys.zeta; const wn = sys.wn;
            ctx.strokeStyle = hoverPoleS ? '#fcd34d' : '#f43f5e'; ctx.lineWidth = hoverPoleS ? 4 : 3;
            const drawX = (px, py) => {
                ctx.beginPath(); ctx.moveTo(px-8, py-8); ctx.lineTo(px+8, py+8); ctx.moveTo(px+8, py-8); ctx.lineTo(px-8, py+8); ctx.stroke();
                ctx.beginPath(); ctx.arc(px, py, 15, 0, Math.PI*2); ctx.fillStyle = 'transparent'; ctx.fill();
            };

            if (Math.abs(z) < 1) { 
                const pReal = -z * wn; const pImag = wn * Math.sqrt(1 - z*z);
                drawX(cx + pReal*scale, cy - pImag*scale); drawX(cx + pReal*scale, cy + pImag*scale);
                ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + pReal*scale, cy - pImag*scale);
                ctx.strokeStyle = 'rgba(244, 114, 182, 0.4)'; ctx.lineWidth = 1; ctx.setLineDash([3,3]); ctx.stroke(); ctx.setLineDash([]);

                const sigmaX = cx + pReal * scale;
                const wdYTop = cy - pImag * scale;
                const wdYBot = cy + pImag * scale;
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([6,4]);
                ctx.beginPath(); ctx.moveTo(cx, wdYTop); ctx.lineTo(sigmaX, wdYTop); ctx.moveTo(cx, wdYBot); ctx.lineTo(sigmaX, wdYBot); ctx.stroke();
                ctx.strokeStyle = 'rgba(244, 114, 182, 0.55)';
                ctx.beginPath(); ctx.moveTo(sigmaX, cy); ctx.lineTo(sigmaX, wdYTop); ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = '#38bdf8'; ctx.font = 'bold 11px sans-serif';
                ctx.fillText(`wd = ${pImag.toFixed(2)}`, cx + 8, wdYTop - 6);
                ctx.fillStyle = '#f472b6';
                ctx.fillText(`sigma = ${(z * wn).toFixed(2)}`, sigmaX + 5, cy - 8);
                if(sys.lockWd) {
                    ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
                    ctx.fillRect(0, wdYTop - 2, w, 4);
                    ctx.fillRect(0, wdYBot - 2, w, 4);
                }
            } else { 
                const root = Math.sqrt(z*z - 1);
                drawX(cx + wn*(-z + root)*scale, cy); drawX(cx + wn*(-z - root)*scale, cy);
            }

            // Zero
            if (sys.hasZero) {
                const zPx = cx + sys.zeroPos * scale;
                ctx.beginPath(); ctx.arc(zPx, cy, hoverZeroS ? 8 : 6, 0, Math.PI*2);
                ctx.strokeStyle = hoverZeroS ? '#34d399' : '#10b981'; ctx.lineWidth = hoverZeroS ? 4 : 3; ctx.stroke(); 
                ctx.beginPath(); ctx.arc(zPx, cy, 15, 0, Math.PI*2); ctx.fillStyle = 'transparent'; ctx.fill();
            }

            ctx.fillStyle = '#94a3b8'; ctx.font = '12px sans-serif';
            ctx.fillText('jÏ‰', cx + 5, 15); ctx.fillText('Ïƒ', w - 15, cy - 5);

            if (mouseState.splane) {
                const ms = mouseState.splane;
                let realVal = (ms.x - cx) / scale; let imagVal = -(ms.y - cy) / scale;
                drawCrosshair(ctx, ms.x, ms.y, `Ïƒ: ${realVal.toFixed(2)}`, `jÏ‰: ${imagVal.toFixed(2)}`);
            }
        }

        function drawZPlane() {
            const ctx = ctxZPlane; const w = ctx.canvas.width; const h = ctx.canvas.height;
            const cx = w / 2; const cy = h / 2; const scale = Math.min(w, h) * 0.4; 
            
            ctx.clearRect(0,0,w,h);
            ctx.fillStyle = 'rgba(239, 68, 68, 0.05)'; ctx.fillRect(0, 0, w, h);
            ctx.beginPath(); ctx.arc(cx, cy, scale, 0, Math.PI*2); ctx.fillStyle = 'rgba(16, 185, 129, 0.1)'; ctx.fill();

            ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0,cy); ctx.lineTo(w,cy); ctx.moveTo(cx,0); ctx.lineTo(cx,h); ctx.stroke();
            ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, scale, 0, Math.PI*2); ctx.stroke();

            const Ts = sys.Ts; const z_zeta = sys.zeta; const z_wn = sys.wn;
            ctx.strokeStyle = hoverPoleZ ? '#fcd34d' : '#f43f5e'; ctx.lineWidth = hoverPoleZ ? 4 : 3;

            const drawX = (px, py) => {
                ctx.beginPath(); ctx.moveTo(px-7, py-7); ctx.lineTo(px+7, py+7); ctx.moveTo(px+7, py-7); ctx.lineTo(px-7, py+7); ctx.stroke();
                ctx.beginPath(); ctx.arc(px, py, 15, 0, Math.PI*2); ctx.fillStyle = 'transparent'; ctx.fill();
            };

            let poles = [];
            if (Math.abs(z_zeta) < 1) {
                poles.push({r: -z_zeta * z_wn, i: z_wn * Math.sqrt(1 - z_zeta*z_zeta)});
                poles.push({r: -z_zeta * z_wn, i: -z_wn * Math.sqrt(1 - z_zeta*z_zeta)});
            } else {
                const root = Math.sqrt(z_zeta*z_zeta - 1);
                poles.push({r: z_wn * (-z_zeta + root), i: 0});
                poles.push({r: z_wn * (-z_zeta - root), i: 0});
            }

            poles.forEach(p => {
                const mag = Math.exp(p.r * Ts); const angle = p.i * Ts;
                drawX(cx + mag * Math.cos(angle) * scale, cy - mag * Math.sin(angle) * scale);
            });

            if (sys.hasZero) {
                const magZ = Math.exp(sys.zeroPos * Ts); const zPx = cx + magZ * scale;
                ctx.beginPath(); ctx.arc(zPx, cy, hoverZeroZ ? 8 : 6, 0, Math.PI*2);
                ctx.strokeStyle = hoverZeroZ ? '#34d399' : '#10b981'; ctx.lineWidth = hoverZeroZ ? 4 : 3; ctx.stroke();
                ctx.beginPath(); ctx.arc(zPx, cy, 15, 0, Math.PI*2); ctx.fillStyle = 'transparent'; ctx.fill();
            }

            ctx.fillStyle = '#94a3b8'; ctx.font = '12px sans-serif';
            ctx.fillText('Im(z)', cx + 5, 15); ctx.fillText('Re(z)', w - 35, cy - 5);
            ctx.fillStyle = '#38bdf8'; ctx.font = '10px sans-serif';
            ctx.fillText(`Ts = ${Ts.toFixed(3)}s`, 12, h - 12);

            if (mouseState.zplane) {
                const ms = mouseState.zplane;
                let realVal = (ms.x - cx) / scale; let imagVal = -(ms.y - cy) / scale;
                drawCrosshair(ctx, ms.x, ms.y, `Re(z): ${realVal.toFixed(2)}`, `Im(z): ${imagVal.toFixed(2)}`);
            }
        }

        function drawNyquist() {
            const ctx = ctxNyquist; const w = ctx.canvas.width; const h = ctx.canvas.height;
            ctx.clearRect(0,0,w,h);
            const cx = w * 0.6; const cy = h / 2; const scale = Math.min(w, h) * 0.25; 

            ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1; ctx.beginPath();
            ctx.moveTo(0,cy); ctx.lineTo(w,cy); ctx.moveTo(cx,0); ctx.lineTo(cx,h); ctx.stroke();

            const pt1x = cx - scale;
            ctx.beginPath(); ctx.moveTo(pt1x, cy-5); ctx.lineTo(pt1x, cy+5); ctx.moveTo(pt1x-5, cy); ctx.lineTo(pt1x+5, cy);
            ctx.strokeStyle = '#f87171'; ctx.lineWidth = 2; ctx.stroke();
            ctx.fillStyle = '#f87171'; ctx.font = '10px sans-serif'; ctx.fillText("-1", pt1x - 10, cy + 15);

            ctx.beginPath(); ctx.arc(cx, cy, scale, 0, Math.PI*2);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)'; ctx.lineWidth = 1; ctx.stroke();

            ctx.beginPath(); ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2; 
            const z = sys.zeta; const wn = sys.wn; 
            const isBp = (sys.type === 'rlc_bp'); const isHp = (sys.type === 'rlc_hp');
            let hasStarted = false;

            for(let lw = -2; lw <= 3; lw += 0.02) {
                const omega = Math.pow(10, lw);
                const denReal = wn*wn - omega*omega; const denImag = 2*z*wn*omega; const denMagSq = denReal*denReal + denImag*denImag;
                let numReal = isHp ? -omega*omega : (isBp ? 0 : wn*wn); let numImag = isBp ? 2*z*wn*omega : 0; 

                if (sys.hasZero) {
                    const zFactorR = 1; const zFactorI = -omega / sys.zeroPos;
                    const tempReal = numReal * zFactorR - numImag * zFactorI;
                    const tempImag = numReal * zFactorI + numImag * zFactorR;
                    numReal = tempReal; numImag = tempImag;
                }

                const real = (numReal*denReal + numImag*denImag) / denMagSq;
                const imag = (numImag*denReal - numReal*denImag) / denMagSq;
                const px = cx + real * scale; const py = cy - imag * scale; 
                if(!hasStarted) { ctx.moveTo(px, py); hasStarted = true; } else ctx.lineTo(px, py);
            }
            ctx.stroke();

            ctx.beginPath(); ctx.strokeStyle = 'rgba(251, 146, 60, 0.4)'; ctx.setLineDash([4,4]); hasStarted = false;
            for(let lw = -2; lw <= 3; lw += 0.02) {
                const omega = Math.pow(10, lw);
                const denReal = wn*wn - omega*omega; const denImag = 2*z*wn*omega; const denMagSq = denReal*denReal + denImag*denImag;
                let numReal = isHp ? -omega*omega : (isBp ? 0 : wn*wn); let numImag = isBp ? 2*z*wn*omega : 0; 
                if (sys.hasZero) {
                    const zFactorR = 1; const zFactorI = -omega / sys.zeroPos;
                    const tempReal = numReal * zFactorR - numImag * zFactorI;
                    const tempImag = numReal * zFactorI + numImag * zFactorR;
                    numReal = tempReal; numImag = tempImag;
                }
                const real = (numReal*denReal + numImag*denImag) / denMagSq;
                const imag = (numImag*denReal - numReal*denImag) / denMagSq;
                const px = cx + real * scale; const py = cy + imag * scale; 
                if(!hasStarted) { ctx.moveTo(px, py); hasStarted = true; } else ctx.lineTo(px, py);
            }
            ctx.stroke(); ctx.setLineDash([]);

            if (mouseState.nyquist) {
                const ms = mouseState.nyquist;
                let realVal = (ms.x - cx) / scale; let imagVal = -(ms.y - cy) / scale;
                drawCrosshair(ctx, ms.x, ms.y, `Re: ${realVal.toFixed(2)}`, `Im: ${imagVal.toFixed(2)}`);
            }
        }

        function getRootLocusRoots(kValue) {
            const a = 2 * sys.zeta * sys.wn;
            const disc = a * a - 4 * kValue;
            if(disc >= 0) {
                const root = Math.sqrt(disc);
                return [
                    { r: (-a + root) / 2, i: 0 },
                    { r: (-a - root) / 2, i: 0 }
                ];
            }
            return [
                { r: -a / 2, i: Math.sqrt(-disc) / 2 },
                { r: -a / 2, i: -Math.sqrt(-disc) / 2 }
            ];
        }

        function drawRootLocus() {
            const ctx = ctxRootLocus; const w = ctx.canvas.width; const h = ctx.canvas.height;
            ctx.clearRect(0,0,w,h);
            const a = 2 * sys.zeta * sys.wn;
            const currentK = sys.wn * sys.wn;
            const maxK = Math.max(currentK * 4, a * a * 1.25, 1);
            const kNow = currentK * sys.rootGainMul;
            const breakK = a * a / 4;
            const stable = a > 0 && kNow > 0;

            const rootsAtMax = getRootLocusRoots(maxK);
            const maxImag = Math.max(2, ...rootsAtMax.map(p => Math.abs(p.i)), sys.wn * 1.35);
            const minReal = Math.min(-Math.abs(a) - 2, -sys.wn * 1.8, -2);
            const maxReal = Math.max(2, Math.abs(a) * 0.35 + 1);
            const padX = 52, padY = 28;
            const plotW = w - padX * 2, plotH = h - padY * 2;
            const mapX = (x) => padX + ((x - minReal) / (maxReal - minReal)) * plotW;
            const mapY = (y) => h - padY - ((y + maxImag) / (2 * maxImag)) * plotH;

            ctx.fillStyle = 'rgba(16, 185, 129, 0.06)';
            ctx.fillRect(padX, padY, Math.max(0, mapX(0) - padX), plotH);
            ctx.fillStyle = 'rgba(239, 68, 68, 0.06)';
            ctx.fillRect(mapX(0), padY, w - padX - mapX(0), plotH);

            ctx.strokeStyle = 'rgba(51, 65, 85, 0.65)'; ctx.lineWidth = 1; ctx.beginPath();
            for(let x = Math.ceil(minReal); x <= maxReal; x += 1) { ctx.moveTo(mapX(x), padY); ctx.lineTo(mapX(x), h - padY); }
            for(let y = -Math.floor(maxImag); y <= maxImag; y += 1) { ctx.moveTo(padX, mapY(y)); ctx.lineTo(w - padX, mapY(y)); }
            ctx.stroke();

            ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2; ctx.beginPath();
            ctx.moveTo(padX, mapY(0)); ctx.lineTo(w - padX, mapY(0));
            ctx.moveTo(mapX(0), padY); ctx.lineTo(mapX(0), h - padY);
            ctx.stroke();

            const branchA = [], branchB = [];
            for(let i=0; i<=420; i++) {
                const k = (i / 420) * maxK;
                const roots = getRootLocusRoots(k);
                branchA.push(roots[0]);
                branchB.push(roots[1]);
            }

            const drawBranch = (points, color) => {
                ctx.beginPath();
                points.forEach((p, idx) => {
                    const px = mapX(p.r), py = mapY(p.i);
                    if(idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                });
                ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
            };
            drawBranch(branchA, '#fb7185');
            drawBranch(branchB, '#38bdf8');

            const drawX = (x, y, color = '#f8fafc') => {
                ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath();
                ctx.moveTo(x-7, y-7); ctx.lineTo(x+7, y+7);
                ctx.moveTo(x+7, y-7); ctx.lineTo(x-7, y+7);
                ctx.stroke();
            };
            const drawDot = (x, y, color) => {
                ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
            };

            drawX(mapX(0), mapY(0), '#f8fafc');
            drawX(mapX(-a), mapY(0), '#f8fafc');
            if(a > 0 && breakK <= maxK) {
                drawDot(mapX(-a / 2), mapY(0), '#facc15');
                ctx.fillStyle = '#facc15'; ctx.font = '10px sans-serif';
                ctx.fillText('breakaway', mapX(-a / 2) + 8, mapY(0) - 8);
            }

            const nowRoots = getRootLocusRoots(kNow);
            nowRoots.forEach(p => {
                ctx.beginPath(); ctx.arc(mapX(p.r), mapY(p.i), 8, 0, Math.PI * 2);
                ctx.fillStyle = '#facc15'; ctx.fill();
                ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.stroke();
            });

            if(a > 0) {
                ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([4,4]);
                ctx.beginPath(); ctx.moveTo(mapX(-a / 2), padY); ctx.lineTo(mapX(-a / 2), h - padY); ctx.stroke(); ctx.setLineDash([]);
            }

            ctx.fillStyle = '#94a3b8'; ctx.font = '11px sans-serif';
            ctx.fillText('jÏ‰', mapX(0) + 5, padY + 12);
            ctx.fillText('Ïƒ', w - padX + 8, mapY(0) - 5);
            ctx.fillStyle = '#f8fafc'; ctx.font = '10px sans-serif';
            ctx.fillText('x polos de malha aberta: 0 e -a', padX + 8, h - 10);

            const r0 = nowRoots[0], r1 = nowRoots[1];
            const info = document.getElementById('root-locus-info');
            if(info) {
                info.innerHTML = `
                    <div class="font-bold text-rose-300 mb-1">Leitura do LGR</div>
                    <div class="grid grid-cols-2 gap-x-2 gap-y-1">
                        <span>a = 2Î¶Ï‰n</span><strong class="text-right">${a.toFixed(2)}</strong>
                        <span>K atual</span><strong class="text-right">${kNow.toFixed(2)}</strong>
                        <span>K breakaway</span><strong class="text-right">${breakK.toFixed(2)}</strong>
                        <span>polos</span><strong class="text-right">${r0.r.toFixed(2)} ${Math.abs(r0.i) > 0.01 ? `Â± j${Math.abs(r0.i).toFixed(2)}` : ', ' + r1.r.toFixed(2)}</strong>
                        <span>condicao</span><strong class="text-right ${stable ? 'text-emerald-300' : 'text-red-300'}">${stable ? 'estavel' : 'instavel/marginal'}</strong>
                    </div>
                    <div class="mt-2 text-slate-400">O ponto amarelo anda sobre o lugar das raizes quando K muda. Em K = Ï‰nÂ² ele coincide com os polos do sistema atual.</div>`;
            }
        }

        function drawTimeResponse() {
            const ctx = ctxTime; const w = ctx.canvas.width; const h = ctx.canvas.height;
            ctx.clearRect(0,0,w,h);
            const padX = 60, padY = 30; const plotW = w - padX*2; const plotH = h - padY*2;
            
            const tMax = sys.tMax; 
            const data = computeStepResponse(tMax, 800);
            
            let dataMax = Math.max(...data.map(d=>d.y)); let dataMin = Math.min(...data.map(d=>d.y));
            let yMin = -0.5; let yMax = 2.0; 
            
            if (sys.inputType === 'ramp') { yMax = tMax * 1.1; yMin = -0.1 * tMax; } 
            else if (sys.inputType === 'impulse') { yMax = dataMax > 1 ? dataMax * 1.2 : 1.5; yMin = dataMin < -1 ? dataMin * 1.2 : -0.5; } 
            else {
                if(dataMax > 1.8 && dataMax < 10) yMax = Math.ceil(dataMax * 1.2);
                if(sys.zeta < 0) { yMin = -5; yMax = 5; }
                if(sys.type === 'rlc_bp' || sys.type === 'rlc_hp') { yMin = -1.0; yMax = 1.0; }
            }
            if(yMax - yMin < 2) { let mid = (yMax+yMin)/2; yMax = mid+1; yMin = mid-1; }
            const yRange = yMax - yMin;

            const mapX = (t) => padX + (t / tMax) * plotW; const mapY = (y) => h - padY - ((y - yMin) / yRange) * plotH;

            ctx.strokeStyle = 'rgba(51, 65, 85, 0.5)'; ctx.lineWidth = 1; ctx.beginPath();
            let tStep = tMax > 10 ? 5 : (tMax < 2 ? 0.2 : 1); let yStep = yRange > 10 ? Math.ceil(yRange/5) : 0.5;
            for(let t=0; t<=tMax; t+=tStep) { ctx.moveTo(mapX(t), padY); ctx.lineTo(mapX(t), h-padY); }
            for(let y=Math.floor(yMin); y<=yMax; y+=yStep) { ctx.moveTo(padX, mapY(y)); ctx.lineTo(w-padX, mapY(y)); }
            ctx.stroke();

            const isStd = sys.type === 'rlc_lp' || sys.type === 'motor';
            const isBp = sys.type === 'rlc_bp'; const isHp = sys.type === 'rlc_hp';
            
            let settleCenter = 1.0; let settleBand = 0.02;
            if (sys.inputType === 'step') {
                settleCenter = isStd ? 1.0 : 0.0; 
                settleBand = isStd ? 0.02 : 0.02 * Math.max(...data.map(d=>Math.abs(d.y))); if(settleBand < 0.02) settleBand = 0.02;
            } else if (sys.inputType === 'impulse') {
                settleCenter = 0.0; settleBand = 0.02 * Math.max(...data.map(d=>Math.abs(d.y))); if(settleBand < 0.02) settleBand = 0.02;
            }

            if (sys.zeta > 0 && sys.inputType !== 'ramp') {
                ctx.fillStyle = 'rgba(16, 185, 129, 0.15)'; 
                const rectY = mapY(settleCenter + settleBand); const rectH = mapY(settleCenter - settleBand) - rectY;
                ctx.fillRect(padX, rectY, plotW, rectH);
                ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)'; ctx.setLineDash([4,4]);
                ctx.beginPath(); ctx.moveTo(padX, mapY(settleCenter + settleBand)); ctx.lineTo(w-padX, mapY(settleCenter + settleBand)); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(padX, mapY(settleCenter - settleBand)); ctx.lineTo(w-padX, mapY(settleCenter - settleBand)); ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = '#34d399'; ctx.font = '10px sans-serif'; ctx.fillText('Faixa 2%', w - padX + 5, mapY(settleCenter));
            }

            ctx.beginPath(); ctx.setLineDash([5,5]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
            if (sys.inputType === 'step') {
                const refY = isStd ? 1 : 0; ctx.moveTo(padX, mapY(refY)); ctx.lineTo(w-padX, mapY(refY));
            } else if (sys.inputType === 'ramp') {
                ctx.moveTo(mapX(0), mapY(0)); ctx.lineTo(mapX(tMax), mapY(tMax));
            } else if (sys.inputType === 'impulse') {
                ctx.moveTo(padX, mapY(0)); ctx.lineTo(w-padX, mapY(0));
                drawArrow(ctx, mapX(0), mapY(0), mapX(0), mapY(yMax*0.8), '#94a3b8', 'Î´(t)');
            }
            ctx.stroke(); ctx.setLineDash([]);

            if (sys.inputType === 'step' && isStd && sys.zeta > 0 && sys.zeta < 1) {
                const sigma = sys.zeta * sys.wn;
                const amp0 = 1 / Math.sqrt(1 - sys.zeta * sys.zeta);
                const drawEnvelope = (sign) => {
                    ctx.beginPath();
                    for(let i=0; i<=300; i++) {
                        const t = (i / 300) * tMax;
                        const env = 1 + sign * amp0 * Math.exp(-sigma * t);
                        if(i === 0) ctx.moveTo(mapX(t), mapY(env)); else ctx.lineTo(mapX(t), mapY(env));
                    }
                    ctx.stroke();
                };
                ctx.strokeStyle = 'rgba(244, 114, 182, 0.55)';
                ctx.lineWidth = 1.5;
                ctx.setLineDash([8,5]);
                drawEnvelope(1);
                drawEnvelope(-1);
                ctx.setLineDash([]);
                ctx.fillStyle = '#f472b6';
                ctx.font = '11px sans-serif';
                ctx.fillText('envelope e^(-sigma t)', padX + 10, mapY(1 + amp0 * Math.exp(-sigma * Math.min(tMax, 0.2))) - 8);

                const wd = sys.wn * Math.sqrt(1 - sys.zeta * sys.zeta);
                const period = 2 * Math.PI / wd;
                if(period < tMax) {
                    const yA = mapY(0.08);
                    drawArrow(ctx, mapX(0), yA, mapX(period), yA, '#38bdf8', `T = ${period.toFixed(2)}s`);
                }
            }

            ctx.beginPath(); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
            data.forEach((p, i) => { 
                let py = p.y; if(py > yMax*1.5) py = yMax*1.5; if(py < yMin*1.5) py = yMin*1.5;
                if(i===0) ctx.moveTo(mapX(p.t), mapY(py)); else ctx.lineTo(mapX(p.t), mapY(py)); 
            });
            ctx.stroke();

            const curT = (sys.time % tMax); let curY = 0;
            for(let i=0; i<data.length-1; i++) { if(curT >= data[i].t && curT <= data[i+1].t) { curY = data[i].y; break; } }
            ctx.beginPath(); ctx.arc(mapX(curT), mapY(curY), 6, 0, Math.PI*2); ctx.fillStyle = '#facc15'; ctx.fill();

            // --- GABARITO DE MÃ‰TRICAS VISUAIS (Calculado de Forma NumÃ©rica por Causa dos Zeros) ---
            let metricsHtml = "";
            let ess_val = (isStd && sys.zeta > 0) ? (2 * sys.zeta / sys.wn) : 0;
            
            if (sys.inputType === 'step') {
                let mp_text = "N/A"; let ts_text = "N/A"; 
                if (isStd && sys.zeta > 0 && sys.zeta < 1) {
                    // Calculo numÃ©rico para abranger os Zeros perfeitamente
                    let peakY = -Infinity; let peakT = 0;
                    let tr_val = 0; let ts_val = 0;
                    data.forEach(d => { 
                        if(d.y > peakY) { peakY = d.y; peakT = d.t; }
                        if(tr_val === 0 && d.y >= 1.0) tr_val = d.t;
                    });
                    
                    // Encontrar o Ãºltimo momento fora da faixa de 2%
                    for(let i=data.length-1; i>=0; i--) {
                        if(Math.abs(data[i].y - 1.0) > 0.02) { ts_val = data[i].t; break; }
                    }

                    let mp_val = peakY - 1.0; if(mp_val < 0) mp_val = 0;

                    if(peakT > 0 && peakT <= tMax && mp_val > 0.01) {
                        drawArrow(ctx, mapX(peakT), mapY(1), mapX(peakT), mapY(peakY), '#f472b6', `Mp = ${(mp_val*100).toFixed(1)}%`);
                        ctx.beginPath(); ctx.setLineDash([2,2]); ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1;
                        ctx.moveTo(mapX(peakT), mapY(peakY)); ctx.lineTo(mapX(peakT), mapY(0)); ctx.stroke(); ctx.setLineDash([]);
                        ctx.fillStyle = '#facc15'; ctx.font = '10px sans-serif'; ctx.fillText(`tp = ${peakT.toFixed(2)}s`, mapX(peakT) + 5, mapY(0) - 10);
                    }
                    if(tr_val > 0 && tr_val <= tMax) {
                        ctx.beginPath(); ctx.setLineDash([2,2]); ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = 1;
                        ctx.moveTo(mapX(tr_val), mapY(1)); ctx.lineTo(mapX(tr_val), mapY(0)); ctx.stroke(); ctx.setLineDash([]);
                        ctx.fillStyle = '#60a5fa'; ctx.font = '10px sans-serif'; ctx.fillText(`tr = ${tr_val.toFixed(2)}s`, mapX(tr_val) + 5, mapY(0) - 25);
                    }
                    if(ts_val > 0 && ts_val <= tMax) {
                        ctx.beginPath(); ctx.setLineDash([3,3]); ctx.strokeStyle = '#34d399'; ctx.lineWidth = 1.5;
                        ctx.moveTo(mapX(ts_val), mapY(1.02)); ctx.lineTo(mapX(ts_val), mapY(0)); ctx.stroke(); ctx.setLineDash([]);
                        ctx.fillStyle = '#34d399'; ctx.font = 'bold 12px sans-serif'; ctx.fillText(`ts = ${ts_val.toFixed(2)}s`, mapX(ts_val) + 5, mapY(0) - 40);
                    }
                    mp_text = (mp_val * 100).toFixed(1) + "%"; ts_text = ts_val.toFixed(2) + "s";
                } else if (isStd && sys.zeta >= 1) {
                    mp_text = "0%"; ts_text = "~" + (4 / (sys.zeta * sys.wn)).toFixed(2) + "s";
                } else if (sys.zeta <= 0) {
                    mp_text = "âˆž"; ts_text = "âˆž"; 
                }
                metricsHtml = `<span>Pico (M<sub>p</sub>):</span> <span class="text-pink-400 font-bold text-right">${mp_text}</span>
                               <span>AcomodaÃ§Ã£o:</span> <span class="text-emerald-400 font-bold text-right">${ts_text}</span>`;
            } 
            else if (sys.inputType === 'ramp') {
                if (sys.zeta > 0 && isStd) {
                    let tEnd = tMax * 0.8;
                    drawArrow(ctx, mapX(tEnd), mapY(tEnd), mapX(tEnd), mapY(tEnd - ess_val), '#f472b6', `ess = ${ess_val.toFixed(2)}`);
                    metricsHtml = `<span>Erro (e<sub>ss</sub>):</span> <span class="text-pink-400 font-bold text-right">${ess_val.toFixed(2)}</span>
                                   <span>AcomodaÃ§Ã£o Erro:</span> <span class="text-emerald-400 font-bold text-right">~${(4/(sys.zeta*sys.wn)).toFixed(1)}s</span>`;
                } else {
                    metricsHtml = `<span>Erro (e<sub>ss</sub>):</span> <span class="text-pink-400 font-bold text-right">âˆž</span>`;
                }
            } 
            else if (sys.inputType === 'impulse') {
                let ts_text = (sys.zeta > 0 && sys.zeta < 1) ? (4 / (sys.zeta * sys.wn)).toFixed(2) + "s" : "N/A";
                let peakY = -Infinity; let peakT = 0;
                data.forEach(d => { if(d.y > peakY) { peakY = d.y; peakT = d.t; } });
                
                if (sys.zeta > 0 && sys.zeta < 1 && isStd) {
                    const ts_val = 4 / (sys.zeta * sys.wn);
                    if(peakT <= tMax && peakY > 0) {
                        drawArrow(ctx, mapX(peakT), mapY(0), mapX(peakT), mapY(peakY), '#f472b6', `Pico MÃ¡x`);
                        ctx.beginPath(); ctx.setLineDash([2,2]); ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1;
                        ctx.moveTo(mapX(peakT), mapY(peakY)); ctx.lineTo(mapX(peakT), mapY(0)); ctx.stroke(); ctx.setLineDash([]);
                        ctx.fillStyle = '#facc15'; ctx.font = '10px sans-serif'; ctx.fillText(`tp = ${peakT.toFixed(2)}s`, mapX(peakT) + 5, mapY(0) - 10);
                    }
                    if(ts_val <= tMax) {
                        ctx.beginPath(); ctx.setLineDash([3,3]); ctx.strokeStyle = '#34d399'; ctx.lineWidth = 1.5;
                        ctx.moveTo(mapX(ts_val), mapY(peakY > 1 ? 0.05*peakY : 0.1)); ctx.lineTo(mapX(ts_val), mapY(0)); ctx.stroke(); ctx.setLineDash([]);
                        ctx.fillStyle = '#34d399'; ctx.font = 'bold 12px sans-serif'; ctx.fillText(`ts = ${ts_val.toFixed(2)}s`, mapX(ts_val) + 5, mapY(0) - 25);
                    }
                }
                metricsHtml = `<span>Pico MÃ¡x:</span> <span class="text-pink-400 font-bold text-right">${dataMax.toFixed(2)}</span>
                               <span>AcomodaÃ§Ã£o (t<sub>s</sub>):</span> <span class="text-emerald-400 font-bold text-right">${ts_text}</span>`;
            }
            
            document.getElementById('metrics-grid').innerHTML = metricsHtml;

            ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2; ctx.beginPath();
            ctx.moveTo(padX, mapY(0)); ctx.lineTo(w-padX, mapY(0)); ctx.moveTo(padX, padY); ctx.lineTo(padX, h-padY); ctx.stroke();
            
            ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 11px sans-serif';
            ctx.fillText('0', padX - 15, mapY(0) + 4); 
            ctx.fillText('Tempo (s)', w - padX + 10, mapY(0) + 4);

            if (mouseState.time) {
                const ms = mouseState.time;
                let tVal = (ms.x - padX) / plotW * tMax;
                let yVal = yMin + (h - padY - ms.y) / plotH * yRange;
                if(tVal >= 0 && tVal <= tMax && ms.y >= padY && ms.y <= h-padY) {
                    drawCrosshair(ctx, ms.x, ms.y, `t: ${tVal.toFixed(2)}s`, `y: ${yVal.toFixed(2)}`);
                }
            }
        }

        function drawBodeMag() {
            const ctx = ctxBodeMag; const w = ctx.canvas.width; const h = ctx.canvas.height;
            ctx.clearRect(0,0,w,h);
            const padX = 40, padY = 20; const plotW = w - padX*2; const plotH = h - padY*2;
            const logMin = -1; const logMax = 2; const logRange = logMax - logMin;
            
            let dbMin = -40; let dbMax = 20;
            if(sys.zeta < 0.1 && sys.zeta > -0.1) dbMax = 40; 
            if(sys.hasZero && sys.type === 'rlc_hp') dbMax = 60; 
            const dbRange = dbMax - dbMin;

            const mapX = (lw) => padX + ((lw - logMin)/logRange) * plotW;
            const mapY = (db) => h - padY - ((db - dbMin)/dbRange) * plotH;

            drawLogGrid(ctx, mapX, logMin, logMax, h, padY);
            ctx.strokeStyle = 'rgba(51, 65, 85, 0.6)'; ctx.lineWidth = 1; ctx.beginPath();
            for(let db=dbMin; db<=dbMax; db+=20) { ctx.moveTo(padX, mapY(db)); ctx.lineTo(w-padX, mapY(db)); }; ctx.stroke();
            ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(padX, mapY(0)); ctx.lineTo(w-padX, mapY(0)); ctx.stroke();

            ctx.beginPath(); ctx.moveTo(padX, mapY(-3)); ctx.lineTo(w-padX, mapY(-3));
            ctx.strokeStyle = 'rgba(248, 113, 113, 0.4)'; ctx.lineWidth = 2; ctx.setLineDash([5,5]); ctx.stroke(); ctx.setLineDash([]);

            ctx.beginPath(); ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3;
            const z = sys.zeta; const wn = sys.wn; 
            const isBp = (sys.type === 'rlc_bp'); const isHp = (sys.type === 'rlc_hp'); const isStd = sys.type === 'rlc_lp' || sys.type === 'motor';

            if(sys.showBodeAsymptotes && !sys.hasZero) {
                ctx.save();
                ctx.beginPath();
                ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
                ctx.lineWidth = 1.5;
                ctx.setLineDash([8, 6]);
                for(let lw = logMin; lw <= logMax; lw += 0.03) {
                    const omega = Math.pow(10, lw);
                    let db = 0;
                    if(isStd) db = omega <= wn ? 0 : -40 * Math.log10(omega / wn);
                    else if(isHp) db = omega <= wn ? 40 * Math.log10(omega / wn) : 0;
                    else if(isBp) db = omega <= wn ? 20 * Math.log10(omega / wn) : -20 * Math.log10(omega / wn);
                    db = clamp(db, dbMin, dbMax);
                    if(lw === logMin) ctx.moveTo(mapX(lw), mapY(db)); else ctx.lineTo(mapX(lw), mapY(db));
                }
                ctx.stroke();
                ctx.restore();
            }

            ctx.beginPath(); ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3;
            let crossed3db = false; let wc_log = null; let cross0db_log = null;

            for(let lw = logMin; lw <= logMax; lw += 0.02) {
                const omega = Math.pow(10, lw);
                const denSq = Math.pow(wn*wn - omega*omega, 2) + Math.pow(2*z*wn*omega, 2);
                let numSq = 0;
                if(isHp) numSq = Math.pow(omega*omega, 2); else if(isBp) numSq = Math.pow(2*z*wn*omega, 2); else numSq = Math.pow(wn*wn, 2);
                
                if(sys.hasZero) { numSq = numSq * (1 + Math.pow(omega/sys.zeroPos, 2)); }

                let mag = Math.sqrt(numSq / denSq); let db = 20 * Math.log10(mag);
                
                if(isStd && db < -3 && !crossed3db && lw > logMin) { crossed3db = true; wc_log = lw; }
                if(isHp && db > -3 && !crossed3db && lw > logMin) { crossed3db = true; wc_log = lw; }
                if(db < 0 && cross0db_log === null && lw > logMin && z > 0) { cross0db_log = lw; }

                if (db > dbMax) db = dbMax; if (db < dbMin) db = dbMin;
                if (lw === logMin) ctx.moveTo(mapX(lw), mapY(db)); else ctx.lineTo(mapX(lw), mapY(db));
            }
            ctx.stroke();

            document.getElementById('txt-bw').innerHTML = wc_log ? Math.pow(10, wc_log).toFixed(1) + " rad/s" : "N/A";
            window.wgc_log = cross0db_log; 

            if(sys.showBodeMarker) {
                const markerLog = Math.log10(sys.markerW);
                if(markerLog >= logMin && markerLog <= logMax) {
                    const fr = getFrequencyResponse(sys.markerW);
                    const markerDb = clamp(fr.db, dbMin, dbMax);
                    ctx.beginPath(); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5; ctx.setLineDash([4,4]);
                    ctx.moveTo(mapX(markerLog), padY); ctx.lineTo(mapX(markerLog), h-padY); ctx.stroke(); ctx.setLineDash([]);
                    ctx.beginPath(); ctx.arc(mapX(markerLog), mapY(markerDb), 4, 0, Math.PI*2); ctx.fillStyle = '#38bdf8'; ctx.fill();
                    ctx.fillStyle = '#38bdf8'; ctx.font = '10px sans-serif';
                    ctx.fillText(`${fr.db.toFixed(1)} dB`, mapX(markerLog) + 6, mapY(markerDb) - 6);
                }
            }

            ctx.fillStyle = '#94a3b8'; ctx.font = '10px sans-serif'; ctx.textAlign = 'right';
            ctx.fillText(dbMax.toString(), padX - 5, mapY(dbMax) + 4); ctx.fillText('0', padX - 5, mapY(0) + 4);
            ctx.fillText(dbMin.toString(), padX - 5, mapY(dbMin) + 4); ctx.textAlign = 'left';

            if (mouseState.bodemag) {
                const ms = mouseState.bodemag;
                let lwVal = logMin + (ms.x - padX) / plotW * logRange;
                let wVal = Math.pow(10, lwVal);
                let dbVal = dbMin + (h - padY - ms.y) / plotH * dbRange;
                if(lwVal >= logMin && lwVal <= logMax && ms.y >= padY && ms.y <= h-padY) {
                    drawCrosshair(ctx, ms.x, ms.y, `Ï‰: ${wVal.toFixed(1)} rad/s`, `Mag: ${dbVal.toFixed(1)} dB`);
                }
            }
        }

        function drawBodePhase() {
            const ctx = ctxBodePhase; const w = ctx.canvas.width; const h = ctx.canvas.height;
            ctx.clearRect(0,0,w,h);
            const padX = 40, padY = 20; const plotW = w - padX*2; const plotH = h - padY*2;
            const logMin = -1; const logMax = 2; const logRange = logMax - logMin;
            const isBp = (sys.type === 'rlc_bp'); const isHp = (sys.type === 'rlc_hp');
            
            const z = sys.zeta; const wn = sys.wn;
            let phaseData = []; let unwrappedOffset = 0; let prevPhaseDeg = null;

            for(let lw = logMin; lw <= logMax; lw += 0.02) {
                const omega = Math.pow(10, lw);
                let phaseDen = Math.atan2(2*z*wn*omega, wn*wn - omega*omega); 
                let phaseNum = isHp ? Math.PI : (isBp ? Math.PI / 2 : 0);
                
                if (sys.hasZero) { phaseNum += Math.atan2(-omega/sys.zeroPos, 1); }

                let phaseRad = phaseNum - phaseDen;
                let rawDeg = phaseRad * (180/Math.PI);
                
                if(prevPhaseDeg !== null) {
                    let diff = rawDeg - prevPhaseDeg;
                    if(diff > 180) unwrappedOffset -= 360; else if(diff < -180) unwrappedOffset += 360;
                }
                prevPhaseDeg = rawDeg;
                phaseData.push({lw, deg: rawDeg + unwrappedOffset});
            }

            let maxP = Math.max(...phaseData.map(d=>d.deg)); let minP = Math.min(...phaseData.map(d=>d.deg));
            let pMax = Math.ceil(maxP / 90) * 90 + 45; let pMin = Math.floor(minP / 90) * 90 - 45;
            if(pMax - pMin < 180) { pMax += 45; pMin -= 45; }
            const pRange = pMax - pMin;

            const mapX = (lw) => padX + ((lw - logMin)/logRange) * plotW;
            const mapY = (p) => h - padY - ((p - pMin)/pRange) * plotH;

            drawLogGrid(ctx, mapX, logMin, logMax, h, padY);
            ctx.strokeStyle = 'rgba(51, 65, 85, 0.6)'; ctx.lineWidth = 1; ctx.beginPath();
            for(let p=pMin; p<=pMax; p+=90) { ctx.moveTo(padX, mapY(p)); ctx.lineTo(w-padX, mapY(p)); }
            ctx.stroke();
            
            if(-180 >= pMin && -180 <= pMax) {
                ctx.strokeStyle = 'rgba(248, 113, 113, 0.5)'; ctx.lineWidth = 2; ctx.beginPath();
                ctx.moveTo(padX, mapY(-180)); ctx.lineTo(w-padX, mapY(-180)); ctx.stroke();
            }

            ctx.beginPath(); ctx.strokeStyle = '#a855f7'; ctx.lineWidth = 3;
            let pm_deg = "N/A";

            phaseData.forEach((d, i) => {
                if (i === 0) ctx.moveTo(mapX(d.lw), mapY(d.deg)); else ctx.lineTo(mapX(d.lw), mapY(d.deg));
                
                if(window.wgc_log && Math.abs(d.lw - window.wgc_log) < 0.02) {
                    pm_deg = (180 + d.deg).toFixed(1) + "Â°";
                    ctx.beginPath(); ctx.moveTo(mapX(d.lw), mapY(-180)); ctx.lineTo(mapX(d.lw), mapY(d.deg));
                    ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2; ctx.setLineDash([4,4]); ctx.stroke(); ctx.setLineDash([]);
                    ctx.beginPath(); ctx.strokeStyle = '#a855f7'; ctx.lineWidth = 3; 
                }
            });
            ctx.stroke();

            document.getElementById('txt-pm').innerHTML = pm_deg;

            if(sys.showBodeMarker) {
                const markerLog = Math.log10(sys.markerW);
                if(markerLog >= logMin && markerLog <= logMax) {
                    const fr = getFrequencyResponse(sys.markerW);
                    const markerPhase = clamp(fr.phase, pMin, pMax);
                    ctx.beginPath(); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5; ctx.setLineDash([4,4]);
                    ctx.moveTo(mapX(markerLog), padY); ctx.lineTo(mapX(markerLog), h-padY); ctx.stroke(); ctx.setLineDash([]);
                    ctx.beginPath(); ctx.arc(mapX(markerLog), mapY(markerPhase), 4, 0, Math.PI*2); ctx.fillStyle = '#38bdf8'; ctx.fill();
                    ctx.fillStyle = '#38bdf8'; ctx.font = '10px sans-serif';
                    ctx.fillText(`${fr.phase.toFixed(1)}Â°`, mapX(markerLog) + 6, mapY(markerPhase) - 6);
                }
            }

            ctx.fillStyle = '#94a3b8'; ctx.font = '10px sans-serif'; ctx.textAlign = 'right';
            ctx.fillText(pMax + 'Â°', padX - 5, mapY(pMax) + 4);
            ctx.fillText(pMin + 'Â°', padX - 5, mapY(pMin) + 4);
            ctx.textAlign = 'left'; ctx.fillText('rad/s', w - padX + 5, h - padY);

            if (mouseState.bodephase) {
                const ms = mouseState.bodephase;
                let lwVal = logMin + (ms.x - padX) / plotW * logRange;
                let wVal = Math.pow(10, lwVal);
                let pVal = pMin + (h - padY - ms.y) / plotH * pRange;
                if(lwVal >= logMin && lwVal <= logMax && ms.y >= padY && ms.y <= h-padY) {
                    drawCrosshair(ctx, ms.x, ms.y, `Ï‰: ${wVal.toFixed(1)} rad/s`, `Fase: ${pVal.toFixed(1)}Â°`);
                }
            }
        }

        function drawAll() {
            drawSPlane(); drawZPlane(); drawNyquist(); drawRootLocus(); drawTimeResponse(); drawBodeMag(); drawBodePhase();
        }

        function animateLoop() {
            sys.time += 0.03;
            drawTimeResponse();
            requestAnimationFrame(animateLoop);
        }

        // --- SETUP MOUSE EVENTOS GERAIS E DRAG ---
        function getCanvasMousePos(canvas, e) {
            const rect = canvas.getBoundingClientRect();
            return {
                x: (e.clientX - rect.left) * (canvas.width / rect.width),
                y: (e.clientY - rect.top) * (canvas.height / rect.height)
            };
        }

        function initMouseEvents() {
            const canvTime = ctxTime.canvas;
            canvTime.addEventListener('wheel', (e) => {
                e.preventDefault();
                sys.tMax *= (e.deltaY > 0 ? 1.1 : 0.9);
                if(sys.tMax < 0.2) sys.tMax = 0.2; if(sys.tMax > 50) sys.tMax = 50;
                setValue('ov-tmax', clamp(sys.tMax, 0.5, 30).toFixed(1));
                setText('ov-tmax-val', sys.tMax.toFixed(1) + ' s');
                drawTimeResponse();
            });

            const hoverMap = [
                { id: 'splane', ctx: ctxSPlane }, { id: 'zplane', ctx: ctxZPlane }, 
                { id: 'nyquist', ctx: ctxNyquist }, { id: 'time', ctx: ctxTime }, 
                { id: 'bodemag', ctx: ctxBodeMag }, { id: 'bodephase', ctx: ctxBodePhase }
            ];

            hoverMap.forEach(h => {
                h.ctx.canvas.addEventListener('mousemove', (e) => {
                    mouseState[h.id] = getCanvasMousePos(h.ctx.canvas, e);
                    if(h.id === 'splane') handleSDrag(e);
                    if(h.id === 'zplane') handleZDrag(e);
                    drawAll();
                });
                h.ctx.canvas.addEventListener('mouseleave', () => {
                    mouseState[h.id] = null;
                    if(h.id === 'splane') { isDraggingS = false; hoverPoleS = false; isDraggingZeroS = false; hoverZeroS = false; }
                    if(h.id === 'zplane') { isDraggingZ = false; hoverPoleZ = false; isDraggingZeroZ = false; hoverZeroZ = false; }
                    drawAll();
                });
            });

            ctxSPlane.canvas.addEventListener('mousedown', () => { 
                if(hoverZeroS) isDraggingZeroS = true;
                else if(hoverPoleS) isDraggingS = true; 
            });
            ctxSPlane.canvas.addEventListener('mouseup', () => { isDraggingS = false; isDraggingZeroS = false; });
            ctxZPlane.canvas.addEventListener('mousedown', () => { 
                if(hoverZeroZ) isDraggingZeroZ = true;
                else if(hoverPoleZ) isDraggingZ = true; 
            });
            ctxZPlane.canvas.addEventListener('mouseup', () => { isDraggingZ = false; isDraggingZeroZ = false; });
        }

        function handleSDrag(e) {
            const w = ctxSPlane.canvas.width; const h = ctxSPlane.canvas.height;
            const cx = w * 0.7; const cy = h / 2; const scale = Math.min(w, h) * 0.4 / 15;
            const ms = mouseState.splane;
            const real = (ms.x - cx) / scale; const imag = -(ms.y - cy) / scale;
            
            const pReal = -sys.zeta * sys.wn;
            let pImag = Math.abs(sys.zeta) < 1 ? sys.wn * Math.sqrt(1 - sys.zeta*sys.zeta) : 0;
            hoverPoleS = (Math.sqrt(Math.pow(real - pReal, 2) + Math.pow(Math.abs(imag) - pImag, 2)) < 2.0);
            
            if (sys.hasZero) hoverZeroS = (Math.sqrt(Math.pow(real - sys.zeroPos, 2) + Math.pow(Math.abs(imag), 2)) < 2.0);
            else hoverZeroS = false;
            
            if (isDraggingS) {
                let new_r = real; let new_i = imag;
                if(Math.abs(new_i) < 0.5) new_i = 0; 
                let new_wn = Math.sqrt(new_r*new_r + new_i*new_i);
                let new_zeta = -new_r / new_wn;
                
                if(new_wn < 1) new_wn = 1; if(new_wn > 15) new_wn = 15;
                if(new_zeta < -1.0) new_zeta = -1.0; if(new_zeta > 2.0) new_zeta = 2.0;

                sys.wn = new_wn; sys.zeta = new_zeta; updateSystem(true);
            } else if (isDraggingZeroS) {
                let new_z = real;
                if(new_z > 15) new_z = 15; if(new_z < -15) new_z = -15;
                if(Math.abs(new_z) < 0.1) new_z = new_z >= 0 ? 0.1 : -0.1;
                sys.zeroPos = new_z; updateSystem(true);
            }
        }

        function handleZDrag(e) {
            const w = ctxZPlane.canvas.width; const h = ctxZPlane.canvas.height;
            const cx = w / 2; const cy = h / 2; const scale = Math.min(w, h) * 0.4;
            const ms = mouseState.zplane;
            const zr = (ms.x - cx) / scale; const zi = -(ms.y - cy) / scale;
            
            const Ts = sys.Ts;
            const magZ = Math.exp(-sys.zeta * sys.wn * Ts);
            const angZ = Math.abs(sys.zeta) < 1 ? (sys.wn * Math.sqrt(1 - sys.zeta*sys.zeta) * Ts) : 0;
            const curr_zr = magZ * Math.cos(angZ); const curr_zi = magZ * Math.sin(angZ);
            hoverPoleZ = (Math.sqrt(Math.pow(zr - curr_zr, 2) + Math.pow(Math.abs(zi) - curr_zi, 2)) < 0.2);

            if (sys.hasZero) {
                const zMag = Math.exp(sys.zeroPos * Ts);
                hoverZeroZ = (Math.sqrt(Math.pow(zr - zMag, 2) + Math.pow(zi, 2)) < 0.2);
            } else {
                hoverZeroZ = false;
            }

            if (isDraggingZ) {
                let r = Math.sqrt(zr*zr + zi*zi);
                let theta = Math.abs(Math.atan2(zi, zr));
                if(r < 0.01) r = 0.01; 
                
                let sigma = Math.log(r) / Ts;
                let wd = theta / Ts;
                if(Math.abs(zi) < 0.05) { wd = 0; } 
                
                let new_wn = Math.sqrt(sigma*sigma + wd*wd);
                let new_zeta = -sigma / new_wn;

                if(new_wn < 1) new_wn = 1; if(new_wn > 15) new_wn = 15;
                if(new_zeta < -1.0) new_zeta = -1.0; if(new_zeta > 2.0) new_zeta = 2.0;

                sys.wn = new_wn; sys.zeta = new_zeta; updateSystem(true);
            } else if (isDraggingZeroZ) {
                let mag = zr; 
                if (mag <= 0.01) mag = 0.01;  
                let new_z = Math.log(mag) / Ts;
                if(new_z > 15) new_z = 15; if(new_z < -15) new_z = -15;
                if(Math.abs(new_z) < 0.1) new_z = new_z >= 0 ? 0.1 : -0.1;
                sys.zeroPos = new_z; updateSystem(true);
            }
        }

        window.onload = () => { resizeCanvases(); initMouseEvents(); setSystemType('rlc_lp'); animateLoop(); };

