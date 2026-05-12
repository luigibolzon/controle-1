let customTool = {
    mode: 'open',
    data: null,
    error: null
};

const ctxCustomPz = document.getElementById('canvas-custom-pz').getContext('2d');
const ctxCustomBode = document.getElementById('canvas-custom-bode').getContext('2d');
const ctxCustomNyquist = document.getElementById('canvas-custom-nyquist').getContext('2d');
const ctxCustomStep = document.getElementById('canvas-custom-step').getContext('2d');

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function setActiveButton(id, active) {
    const el = document.getElementById(id);
    if(el) el.classList.toggle('active', active);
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

function resizeCustomCanvases() {
    [ctxCustomPz.canvas, ctxCustomBode.canvas, ctxCustomNyquist.canvas, ctxCustomStep.canvas].forEach(c => {
        const rect = c.parentElement.getBoundingClientRect();
        c.width = rect.width;
        c.height = rect.height;
    });
    drawCustomAll();
}

        function cc(re, im = 0) { return { re, im }; }
        function cAdd(a, b) { return cc(a.re + b.re, a.im + b.im); }
        function cSub(a, b) { return cc(a.re - b.re, a.im - b.im); }
        function cMul(a, b) { return cc(a.re*b.re - a.im*b.im, a.re*b.im + a.im*b.re); }
        function cScale(a, k) { return cc(a.re * k, a.im * k); }
        function cAbs(a) { return Math.hypot(a.re, a.im); }
        function cDiv(a, b) {
            const den = b.re*b.re + b.im*b.im;
            if(den < 1e-18) return cc(0, 0);
            return cc((a.re*b.re + a.im*b.im)/den, (a.im*b.re - a.re*b.im)/den);
        }

        function formatComplex(z, digits = 2) {
            if(Math.abs(z.im) < 1e-8) return z.re.toFixed(digits);
            if(Math.abs(z.re) < 1e-8) return `${z.im.toFixed(digits)}j`;
            return `${z.re.toFixed(digits)} ${z.im >= 0 ? '+' : '-'} j${Math.abs(z.im).toFixed(digits)}`;
        }

        function parseComplexToken(raw) {
            let token = raw.trim().toLowerCase().replace(/\s+/g, '').replace(/i/g, 'j').replace(/\*/g, '');
            if(!token) return null;
            if(!token.includes('j')) {
                const val = parseFloat(token);
                if(Number.isFinite(val)) return cc(val, 0);
                throw new Error(`Valor complexo invalido: ${raw}`);
            }
            token = token.replace('j', '');
            if(token === '' || token === '+') return cc(0, 1);
            if(token === '-') return cc(0, -1);

            let split = -1;
            for(let i=1; i<token.length; i++) {
                const ch = token[i];
                const prev = token[i-1];
                if((ch === '+' || ch === '-') && prev !== 'e') split = i;
            }

            if(split >= 0) {
                const re = parseFloat(token.slice(0, split));
                const im = parseFloat(token.slice(split));
                if(Number.isFinite(re) && Number.isFinite(im)) return cc(re, im);
            } else {
                const im = parseFloat(token);
                if(Number.isFinite(im)) return cc(0, im);
            }
            throw new Error(`Valor complexo invalido: ${raw}`);
        }

        function parseComplexList(text) {
            return text.split(/[,;\n]+/)
                .map(v => v.trim())
                .filter(Boolean)
                .map(parseComplexToken);
        }

        function polyFromRoots(roots) {
            let coeffs = [cc(1, 0)];
            roots.forEach(root => {
                const next = Array.from({ length: coeffs.length + 1 }, () => cc(0, 0));
                coeffs.forEach((coef, i) => {
                    next[i] = cAdd(next[i], coef);
                    next[i+1] = cSub(next[i+1], cMul(coef, root));
                });
                coeffs = next;
            });
            return coeffs;
        }

        function polyScale(coeffs, k) {
            return coeffs.map(c => cScale(c, k));
        }

        function polyPadLeft(coeffs, len) {
            const out = coeffs.slice();
            while(out.length < len) out.unshift(cc(0, 0));
            return out;
        }

        function polyAdd(a, b) {
            const len = Math.max(a.length, b.length);
            const aa = polyPadLeft(a, len);
            const bb = polyPadLeft(b, len);
            return aa.map((v, i) => cAdd(v, bb[i]));
        }

        function polyTrim(coeffs) {
            const out = coeffs.slice();
            while(out.length > 1 && cAbs(out[0]) < 1e-10) out.shift();
            return out;
        }

        function polyEval(coeffs, s) {
            return coeffs.reduce((acc, coef) => cAdd(cMul(acc, s), coef), cc(0, 0));
        }

        function complexCoeffsToReal(coeffs) {
            let maxImag = 0;
            coeffs.forEach(c => { maxImag = Math.max(maxImag, Math.abs(c.im)); });
            if(maxImag > 1e-5) return null;
            return coeffs.map(c => Math.abs(c.re) < 1e-12 ? 0 : c.re);
        }

        function durandKerner(coeffs) {
            coeffs = polyTrim(coeffs);
            const n = coeffs.length - 1;
            if(n <= 0) return [];
            const lead = coeffs[0];
            coeffs = coeffs.map(c => cDiv(c, lead));
            let radius = 1;
            for(let i=1; i<coeffs.length; i++) radius = Math.max(radius, 1 + cAbs(coeffs[i]));
            let roots = Array.from({ length: n }, (_, i) => {
                const ang = 2 * Math.PI * i / n;
                return cc(radius * Math.cos(ang), radius * Math.sin(ang));
            });

            for(let iter=0; iter<90; iter++) {
                roots = roots.map((root, i) => {
                    let denom = cc(1, 0);
                    roots.forEach((other, j) => { if(i !== j) denom = cMul(denom, cSub(root, other)); });
                    if(cAbs(denom) < 1e-12) denom = cc(1e-12, 0);
                    return cSub(root, cDiv(polyEval(coeffs, root), denom));
                });
            }
            return roots;
        }

        function setCustomMode(mode) {
            customTool.mode = mode;
            setActiveButton('custom-mode-open', mode === 'open');
            setActiveButton('custom-mode-closed', mode === 'closed');
        }

        function loadCustomExample(type) {
            if(type === 'pid') {
                document.getElementById('custom-k').value = 8;
                document.getElementById('custom-k-val').textContent = '8.00';
                document.getElementById('custom-zeros').value = '-1, -3';
                document.getElementById('custom-poles').value = '0, -6, -8';
                setCustomMode('closed');
            } else {
                document.getElementById('custom-k').value = 25;
                document.getElementById('custom-k-val').textContent = '25.00';
                document.getElementById('custom-zeros').value = '';
                document.getElementById('custom-poles').value = '0, -3';
                setCustomMode('closed');
            }
            calculateCustomSystem();
        }

        function calculateCustomSystem() {
            try {
                const zeros = parseComplexList(document.getElementById('custom-zeros').value);
                const openPoles = parseComplexList(document.getElementById('custom-poles').value);
                const k = parseFloat(document.getElementById('custom-k').value);
                if(!Number.isFinite(k)) throw new Error('K precisa ser numerico.');
                const loopNum = polyScale(polyFromRoots(zeros), k);
                const loopDen = polyFromRoots(openPoles);
                let numerator = loopNum;
                let denominator = loopDen;
                let plotPoles = openPoles;

                if(customTool.mode === 'closed') {
                    denominator = polyAdd(loopDen, loopNum);
                    plotPoles = durandKerner(denominator);
                }

                customTool.data = { zeros, openPoles, poles: plotPoles, loopNum, loopDen, numerator, denominator, k, mode: customTool.mode };
                customTool.error = null;
                document.getElementById('custom-status').innerHTML = `
                    <strong>${customTool.mode === 'closed' ? 'T(s)=L/(1+L)' : 'L(s)'}</strong><br>
                    zeros: ${zeros.length ? zeros.map(z => formatComplex(z)).join(', ') : 'nenhum'}<br>
                    polos ${customTool.mode === 'closed' ? 'calculados' : 'informados'}: ${plotPoles.length ? plotPoles.map(p => formatComplex(p)).join(', ') : 'nenhum'}`;
            } catch(err) {
                customTool.data = null;
                customTool.error = err.message;
                document.getElementById('custom-status').innerHTML = `<span class="text-red-300 font-bold">Erro:</span> ${err.message}`;
            }
            drawCustomAll();
        }

        function evalCustomTransfer(data, omega) {
            const s = cc(0, omega);
            const den = polyEval(data.denominator, s);
            if(cAbs(den) < 1e-12) return cc(NaN, NaN);
            return cDiv(polyEval(data.numerator, s), den);
        }

        function customFreqRange(data) {
            const mags = [...data.zeros, ...data.openPoles, ...data.poles]
                .map(cAbs)
                .filter(v => Number.isFinite(v) && v > 1e-4);
            const min = mags.length ? Math.min(...mags) : 1;
            const max = mags.length ? Math.max(...mags) : 10;
            return {
                logMin: clamp(Math.floor(Math.log10(min)) - 1, -4, 1),
                logMax: clamp(Math.ceil(Math.log10(max)) + 1, 1, 4)
            };
        }

        function drawCanvasMessage(ctx, message) {
            ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
            ctx.fillStyle = '#94a3b8';
            ctx.font = '13px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(message, ctx.canvas.width / 2, ctx.canvas.height / 2);
            ctx.textAlign = 'left';
        }

        function drawCustomPz() {
            const ctx = ctxCustomPz; const data = customTool.data;
            if(!data) { drawCanvasMessage(ctx, 'Calcule um sistema para ver polos e zeros.'); return; }
            const w = ctx.canvas.width, h = ctx.canvas.height;
            ctx.clearRect(0,0,w,h);
            const points = [...data.zeros, ...data.poles, cc(0,0)];
            const maxAbs = Math.max(2, ...points.map(p => Math.max(Math.abs(p.re), Math.abs(p.im)))) * 1.25;
            const pad = 34; const scale = Math.min((w-2*pad)/(2*maxAbs), (h-2*pad)/(2*maxAbs));
            const cx = w/2, cy = h/2;
            const mx = x => cx + x*scale; const my = y => cy - y*scale;

            ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.beginPath();
            ctx.moveTo(pad, cy); ctx.lineTo(w-pad, cy); ctx.moveTo(cx, pad); ctx.lineTo(cx, h-pad); ctx.stroke();
            ctx.fillStyle = 'rgba(16, 185, 129, 0.08)'; ctx.fillRect(pad, pad, Math.max(0, cx-pad), h-2*pad);
            ctx.fillStyle = 'rgba(239, 68, 68, 0.08)'; ctx.fillRect(cx, pad, w-pad-cx, h-2*pad);

            data.zeros.forEach(z => {
                ctx.beginPath(); ctx.arc(mx(z.re), my(z.im), 7, 0, Math.PI*2);
                ctx.strokeStyle = '#10b981'; ctx.lineWidth = 3; ctx.stroke();
            });
            data.poles.forEach(p => {
                ctx.beginPath(); ctx.moveTo(mx(p.re)-7, my(p.im)-7); ctx.lineTo(mx(p.re)+7, my(p.im)+7);
                ctx.moveTo(mx(p.re)+7, my(p.im)-7); ctx.lineTo(mx(p.re)-7, my(p.im)+7);
                ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 3; ctx.stroke();
            });
            ctx.fillStyle = '#94a3b8'; ctx.font = '11px sans-serif';
            ctx.fillText('Re', w-pad+5, cy-4); ctx.fillText('jIm', cx+5, pad+10);
        }

        function drawCustomBode() {
            const ctx = ctxCustomBode; const data = customTool.data;
            if(!data) { drawCanvasMessage(ctx, 'Bode aparece depois do calculo.'); return; }
            const w = ctx.canvas.width, h = ctx.canvas.height;
            ctx.clearRect(0,0,w,h);
            const padX = 42, padY = 22, gap = 22;
            const topH = (h - padY*2 - gap) * 0.55;
            const botY = padY + topH + gap;
            const botH = h - botY - padY;
            const { logMin, logMax } = customFreqRange(data);
            const samples = [];
            let prevPhase = null, phaseOffset = 0;
            for(let i=0; i<=420; i++) {
                const lw = logMin + (logMax-logMin)*i/420;
                const omega = Math.pow(10, lw);
                const val = evalCustomTransfer(data, omega);
                const mag = cAbs(val);
                const db = 20 * Math.log10(Math.max(mag, 1e-12));
                let phase = Math.atan2(val.im, val.re) * 180 / Math.PI;
                if(prevPhase !== null) {
                    const diff = phase - prevPhase;
                    if(diff > 180) phaseOffset -= 360;
                    if(diff < -180) phaseOffset += 360;
                }
                prevPhase = phase;
                phase += phaseOffset;
                samples.push({ lw, db, phase });
            }
            let dbMin = Math.floor(Math.min(...samples.map(s => s.db))/20)*20 - 10;
            let dbMax = Math.ceil(Math.max(...samples.map(s => s.db))/20)*20 + 10;
            let phMin = Math.floor(Math.min(...samples.map(s => s.phase))/90)*90 - 45;
            let phMax = Math.ceil(Math.max(...samples.map(s => s.phase))/90)*90 + 45;
            if(dbMax - dbMin < 1) { dbMax += 1; dbMin -= 1; }
            if(phMax - phMin < 1) { phMax += 45; phMin -= 45; }
            const mapX = lw => padX + (lw-logMin)/(logMax-logMin)*(w-2*padX);
            const mapYDb = db => padY + topH - (db-dbMin)/(dbMax-dbMin)*topH;
            const mapYPh = ph => botY + botH - (ph-phMin)/(phMax-phMin)*botH;

            drawLogGrid(ctx, mapX, logMin, logMax, h, padY);
            ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.5; ctx.beginPath();
            samples.forEach((s,i) => { if(i===0) ctx.moveTo(mapX(s.lw), mapYDb(s.db)); else ctx.lineTo(mapX(s.lw), mapYDb(s.db)); });
            ctx.stroke();
            ctx.strokeStyle = '#a855f7'; ctx.lineWidth = 2.5; ctx.beginPath();
            samples.forEach((s,i) => { if(i===0) ctx.moveTo(mapX(s.lw), mapYPh(s.phase)); else ctx.lineTo(mapX(s.lw), mapYPh(s.phase)); });
            ctx.stroke();
            ctx.fillStyle = '#facc15'; ctx.font = '11px sans-serif'; ctx.fillText('Magnitude (dB)', padX, padY+12);
            ctx.fillStyle = '#a855f7'; ctx.fillText('Fase (graus)', padX, botY+12);
        }

        function drawCustomNyquist() {
            const ctx = ctxCustomNyquist; const data = customTool.data;
            if(!data) { drawCanvasMessage(ctx, 'Nyquist aparece depois do calculo.'); return; }
            const { logMin, logMax } = customFreqRange(data);
            const points = [];
            for(let i=0; i<=520; i++) {
                const omega = Math.pow(10, logMin + (logMax-logMin)*i/520);
                const val = evalCustomTransfer(data, omega);
                if(Number.isFinite(val.re) && Number.isFinite(val.im)) points.push(val);
            }
            const w = ctx.canvas.width, h = ctx.canvas.height;
            ctx.clearRect(0,0,w,h);
            const maxAbs = Math.max(1, ...points.map(p => Math.max(Math.abs(p.re), Math.abs(p.im))), 1.2) * 1.2;
            const pad = 30, scale = Math.min((w-2*pad)/(2*maxAbs), (h-2*pad)/(2*maxAbs));
            const cx = w/2, cy = h/2, mx = x => cx + x*scale, my = y => cy - y*scale;
            ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.beginPath();
            ctx.moveTo(pad, cy); ctx.lineTo(w-pad, cy); ctx.moveTo(cx, pad); ctx.lineTo(cx, h-pad); ctx.stroke();
            ctx.beginPath(); ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.5;
            points.forEach((p,i) => { if(i===0) ctx.moveTo(mx(p.re), my(p.im)); else ctx.lineTo(mx(p.re), my(p.im)); });
            ctx.stroke();
            ctx.beginPath(); ctx.moveTo(mx(-1)-5, my(0)); ctx.lineTo(mx(-1)+5, my(0)); ctx.moveTo(mx(-1), my(0)-5); ctx.lineTo(mx(-1), my(0)+5);
            ctx.strokeStyle = '#f87171'; ctx.lineWidth = 2; ctx.stroke();
            ctx.fillStyle = '#f87171'; ctx.font = '10px sans-serif'; ctx.fillText('-1', mx(-1)-9, my(0)+16);
        }

        function simulateCustomStep(data) {
            const numC = polyTrim(data.numerator);
            const denC = polyTrim(data.denominator);
            let num = complexCoeffsToReal(numC);
            let den = complexCoeffsToReal(denC);
            if(!num || !den) return { error: 'Coeficientes complexos: resposta temporal desativada.' };
            while(num.length > 1 && Math.abs(num[0]) < 1e-10) num.shift();
            while(den.length > 1 && Math.abs(den[0]) < 1e-10) den.shift();
            const n = den.length - 1;
            if(n <= 0) return { data: [{t:0,y:num[0]/den[0]}, {t:1,y:num[0]/den[0]}] };
            if(num.length > den.length) return { error: 'Sistema improprio: grau do numerador maior que o denominador.' };
            const lead = den[0];
            den = den.map(v => v/lead);
            num = num.map(v => v/lead);
            while(num.length < n+1) num.unshift(0);
            const D = num[0];
            const a = den.slice(1);
            const C = Array.from({ length: n }, (_, i) => num[n-i] - a[n-1-i]*D);
            const poles = durandKerner(den.map(v => cc(v,0)));
            const decay = poles.filter(p => p.re < -1e-4).map(p => -p.re);
            const imag = poles.map(p => Math.abs(p.im)).filter(v => v > 1e-4);
            let tMax = decay.length ? 8 / Math.min(...decay) : 8;
            if(imag.length) tMax = Math.max(tMax, 4 * 2*Math.PI / Math.max(...imag));
            tMax = clamp(tMax, 2, 40);
            const steps = 700, dt = tMax / steps;
            let x = Array(n).fill(0);
            const deriv = (state) => {
                const dx = Array(n).fill(0);
                for(let i=0; i<n-1; i++) dx[i] = state[i+1];
                let last = 1;
                for(let i=0; i<n; i++) last -= a[n-1-i] * state[i];
                dx[n-1] = last;
                return dx;
            };
            const yOf = (state) => C.reduce((sum, ci, i) => sum + ci*state[i], D);
            const addScaled = (v, k, scale) => v.map((vi, i) => vi + k[i]*scale);
            const out = [];
            for(let step=0; step<=steps; step++) {
                let y = yOf(x);
                if(!Number.isFinite(y)) break;
                y = clamp(y, -1e6, 1e6);
                out.push({ t: step*dt, y });
                const k1 = deriv(x);
                const k2 = deriv(addScaled(x, k1, dt/2));
                const k3 = deriv(addScaled(x, k2, dt/2));
                const k4 = deriv(addScaled(x, k3, dt));
                x = x.map((xi, i) => xi + dt*(k1[i] + 2*k2[i] + 2*k3[i] + k4[i])/6);
                if(x.some(v => !Number.isFinite(v) || Math.abs(v) > 1e8)) break;
            }
            return { data: out };
        }

        function drawCustomStep() {
            const ctx = ctxCustomStep; const data = customTool.data;
            if(!data) { drawCanvasMessage(ctx, 'Resposta ao degrau aparece depois do calculo.'); return; }
            const sim = simulateCustomStep(data);
            if(sim.error) { drawCanvasMessage(ctx, sim.error); return; }
            const pts = sim.data;
            if(!pts.length) { drawCanvasMessage(ctx, 'Resposta numerica divergiu rapido demais.'); return; }
            const w = ctx.canvas.width, h = ctx.canvas.height;
            ctx.clearRect(0,0,w,h);
            const padX = 42, padY = 24;
            let yMin = Math.min(...pts.map(p => p.y), 0), yMax = Math.max(...pts.map(p => p.y), 1);
            if(yMax - yMin < 1) { yMax += 0.5; yMin -= 0.5; }
            const tMax = pts[pts.length-1].t;
            const mapX = t => padX + t/tMax*(w-2*padX);
            const mapY = y => h-padY - (y-yMin)/(yMax-yMin)*(h-2*padY);
            ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.beginPath();
            ctx.moveTo(padX, mapY(0)); ctx.lineTo(w-padX, mapY(0));
            ctx.moveTo(padX, padY); ctx.lineTo(padX, h-padY);
            ctx.stroke();
            ctx.setLineDash([4,4]); ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(padX, mapY(1)); ctx.lineTo(w-padX, mapY(1)); ctx.stroke(); ctx.setLineDash([]);
            ctx.strokeStyle = '#34d399'; ctx.lineWidth = 3; ctx.beginPath();
            pts.forEach((p,i) => { if(i===0) ctx.moveTo(mapX(p.t), mapY(p.y)); else ctx.lineTo(mapX(p.t), mapY(p.y)); });
            ctx.stroke();
            ctx.fillStyle = '#94a3b8'; ctx.font = '10px sans-serif'; ctx.fillText(`t final ${tMax.toFixed(1)}s`, w-padX-70, h-8);
        }

        function drawCustomAll() {
            drawCustomPz();
            drawCustomBode();
            drawCustomNyquist();
            drawCustomStep();
        }



window.addEventListener('resize', resizeCustomCanvases);
window.onload = () => { resizeCustomCanvases(); setCustomMode('open'); calculateCustomSystem(); };
