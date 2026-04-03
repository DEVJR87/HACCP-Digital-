import { Thermometer, Droplet, Package, ClipboardCheck, AlertTriangle, Loader2, AlertCircle, Files, X, Wand2, Trash2, ShieldCheck, Clock, CheckCircle2, CalendarOff, KeyRound, UserCircle, Save } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, deleteDoc, doc, orderBy, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { generateHACCPReportCombined, generateHACCPReportSingleEquipment, generateHACCPReportOils } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';

export default function Dashboard() {
  const [isExportingCombined, setIsExportingCombined] = useState(false);
  const [isExportingIndividual, setIsExportingIndividual] = useState(false);
  const [isExportingOils, setIsExportingOils] = useState(false);
  const [exportError, setExportError] = useState('');
  
  const [showModal, setShowModal] = useState(false);
  const [equipments, setEquipments] = useState<string[]>([]);
  const [selectedEq, setSelectedEq] = useState('');

  const [devClickCount, setDevClickCount] = useState(0);
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [showConfirmGen, setShowConfirmGen] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [generationError, setGenerationError] = useState('');
  
  const [successMessage, setSuccessMessage] = useState('');

  const [staffList, setStaffList] = useState<any[]>([]);
  const [showClosedModal, setShowClosedModal] = useState(false);
  const [closedDate, setClosedDate] = useState(new Date().toISOString().split('T')[0]);
  const [closedReason, setClosedReason] = useState('Encerramento Semanal');
  const [closedStaffId, setClosedStaffId] = useState('');
  const [closedPin, setClosedPin] = useState('');
  const [isClosingDay, setIsClosingDay] = useState(false);
  const [closedError, setClosedError] = useState('');

  const handleTitleClick = () => {
    setDevClickCount(prev => prev + 1);
    if (devClickCount >= 6) { setShowDevPanel(true); setDevClickCount(0); }
  };

  const [stats, setStats] = useState({
    temperaturas: 0, alertas: 0, oleos: 0, alertasOleos: 0, mercadorias: 0, alertasMercadorias: 0, limpezas: 0
  });

  const [diasSemRegisto, setDiasSemRegisto] = useState<number>(0);
  const [docsAExpirar, setDocsAExpirar] = useState<any[]>([]);

  const fetchDashboardData = async () => {
    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      
      const qTemp = query(collection(db, 'temperature_logs'), where('date', '>=', todayStart.toISOString()));
      const snapTemp = await getDocs(qTemp);
      let alertasTemp = 0; snapTemp.forEach(d => { if (d.data().status === 'critical') alertasTemp++; });

      const qOil = query(collection(db, 'oil_logs'), where('date', '>=', todayStart.toISOString()));
      const snapOil = await getDocs(qOil);
      let alertasOil = 0; snapOil.forEach(d => { if (d.data().status === 'critical') alertasOil++; });

      const qGoods = query(collection(db, 'goods_logs'), where('date', '>=', todayStart.toISOString()));
      const snapGoods = await getDocs(qGoods);
      let alertasGoods = 0; snapGoods.forEach(d => { if (d.data().logType === 'critical') alertasGoods++; });

      const qClean = query(collection(db, 'cleaning_logs'), where('date', '>=', todayStart.toISOString()));
      const snapClean = await getDocs(qClean);

      setStats({ temperaturas: snapTemp.size, alertas: alertasTemp, oleos: snapOil.size, alertasOleos: alertasOil, mercadorias: snapGoods.size, alertasMercadorias: alertasGoods, limpezas: snapClean.size });

      const snapEqs = await getDocs(collection(db, 'equipments'));
      setEquipments(snapEqs.docs.map(d => d.data().name).sort());

      const staffSnap = await getDocs(collection(db, 'staff'));
      setStaffList(staffSnap.docs.map(d => ({ id: d.id, ...d.data() })));

      // --- CORREÇÃO DA MATEMÁTICA DOS DIAS PENDENTES ---
      const qLastTemp = query(collection(db, 'temperature_logs'), orderBy('date', 'desc'), limit(1));
      const snapLastTemp = await getDocs(qLastTemp);
      if (!snapLastTemp.empty) {
        const lastDateObj = new Date(snapLastTemp.docs[0].data().date);
        lastDateObj.setHours(0, 0, 0, 0);

        if (lastDateObj.getTime() < todayStart.getTime()) {
          // Só calcula se o último registo for antes de hoje
          const diffTime = todayStart.getTime() - lastDateObj.getTime();
          const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
          setDiasSemRegisto(diffDays);
        } else {
          // Se já tem registos de hoje (ou gerados para o futuro), está tudo OK!
          setDiasSemRegisto(0);
        }
      } else {
        setDiasSemRegisto(999);
      }
      // ---------------------------------------------------

      const snapDocs = await getDocs(collection(db, 'external_services'));
      const expiring: any[] = [];
      snapDocs.forEach(d => {
         const data = d.data();
         if (data.validUntil) {
           const vDate = new Date(data.validUntil);
           const now = new Date();
           const diffDays = Math.ceil((vDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
           if (diffDays <= 30) expiring.push({ ...data, diffDays });
         }
      });
      setDocsAExpirar(expiring);

    } catch (error) { console.error("Erro:", error); }
  };

  useEffect(() => { fetchDashboardData(); }, []);

  const handleExportPDF = async (type: 'combined' | 'individual' | 'oils') => {
    if (type === 'individual' && !selectedEq) { setExportError('Por favor, selecione um equipamento.'); return; }
    if (type === 'combined') setIsExportingCombined(true); else if (type === 'individual') setIsExportingIndividual(true); else setIsExportingOils(true);
    setExportError('');
    try {
      const now = new Date(); const start = startOfMonth(now).toISOString(); const end = endOfMonth(now).toISOString();
      if (type === 'oils') {
        const qOil = query(collection(db, 'oil_logs'), where('date', '>=', start), where('date', '<=', end));
        const snapOil = await getDocs(qOil); const logsOil: any[] = [];
        snapOil.forEach(doc => logsOil.push({ id: doc.id, ...doc.data() }));
        logsOil.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        if (logsOil.length === 0) { setExportError("Não existem registos."); setIsExportingOils(false); return; }
        await generateHACCPReportOils(now, logsOil);
      } else {
        const qTemp = query(collection(db, 'temperature_logs'), where('date', '>=', start), where('date', '<=', end));
        const snapTemp = await getDocs(qTemp); const logsTemp: any[] = [];
        snapTemp.forEach(doc => logsTemp.push({ id: doc.id, ...doc.data() }));
        logsTemp.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        if (logsTemp.length === 0) { setExportError("Não existem registos."); setIsExportingCombined(false); setIsExportingIndividual(false); return; }
        if (type === 'combined') { await generateHACCPReportCombined(now, logsTemp); } 
        else if (type === 'individual') {
          const eqLogs = logsTemp.filter(l => l.equipment === selectedEq);
          if (eqLogs.length === 0) { setExportError(`Máquina "${selectedEq}" sem registos!`); setIsExportingIndividual(false); return; }
          await generateHACCPReportSingleEquipment(now, logsTemp, selectedEq); setShowModal(false);
        }
      }
    } catch (error) { setExportError("Erro ao gerar PDF."); } finally { setIsExportingCombined(false); setIsExportingIndividual(false); setIsExportingOils(false); }
  };

  const handleClearDatabase = async () => {
    setIsDeleting(true);
    try {
      const collections = ['temperature_logs', 'oil_logs', 'goods_logs', 'cleaning_logs'];
      for (const colName of collections) {
        const snap = await getDocs(collection(db, colName));
        const promises = snap.docs.map(d => deleteDoc(doc(db, colName, d.id)));
        await Promise.all(promises);
      }
      await fetchDashboardData(); 
      setShowConfirmDelete(false); setShowDevPanel(false);
      setSuccessMessage("Base de dados apagada com sucesso. Os números foram atualizados para zero!");
    } catch (error) { setGenerationError("Erro ao limpar a base de dados."); } finally { setIsDeleting(false); }
  };

  const executeDataGeneration = async () => {
    setIsGenerating(true); setGenerationError('');
    try {
      const staffSnap = await getDocs(collection(db, 'staff'));
      const staffList = staffSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (staffList.length === 0) throw new Error("Crie pelo menos um funcionário.");

      const eqSnap = await getDocs(collection(db, 'equipments'));
      const equipments = eqSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
      const temps = equipments.filter(e => e.type !== 'fritadeira');
      const fryers = equipments.filter(e => e.type === 'fritadeira');

      const suppliersData = {
        "Coelho Dias": [{ name: "Batata pre frita congelada", type: "frozen" }, { name: "Pataniscas", type: "frozen" }, { name: "Red fish", type: "frozen" }],
        "Recheio": [{ name: "Salsicha fresca", type: "chilled" }, { name: "Picanha", type: "chilled" }, { name: "Batata doce congelada", type: "frozen" }]
      } as any;
      const supKeys = Object.keys(suppliersData);

      let current = new Date(new Date().getFullYear(), 0, 1); 
      const end = new Date();
      const promises = [];
      const daysSinceLastOilChange: Record<string, number> = {};

      const getRandomTime = (dateStr: string, startH: number, endH: number) => {
        let h = Math.floor(Math.random() * (endH - startH + 1)) + startH;
        let m = Math.floor(Math.random() * 60);
        if (h === 22 && m > 30) m = Math.floor(Math.random() * 31);
        return `${dateStr}T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00.000Z`;
      };

      while (current <= end) {
        const dateStr = current.toISOString().split('T')[0];
        const staffMorning = staffList[Math.floor(Math.random() * staffList.length)];
        let staffEvening = staffList[Math.floor(Math.random() * staffList.length)];
        if (staffList.length > 1) { while (staffEvening.id === staffMorning.id) { staffEvening = staffList[Math.floor(Math.random() * staffList.length)]; } }
        
        const timeTempMorning = getRandomTime(dateStr, 9, 12);
        temps.forEach(eq => {
           let temp = eq.type === 'congelacao' ? +(Math.random() * (-18 - -23) + -23).toFixed(1) : eq.type === 'quente' ? +(Math.random() * (85 - 66) + 66).toFixed(1) : +(Math.random() * (3.8 - 1.5) + 1.5).toFixed(1); 
           promises.push(addDoc(collection(db, 'temperature_logs'), { equipment: eq.name, equipmentId: eq.id, temperature: temp, correctiveAction: '', date: timeTempMorning, staffId: staffMorning.id, staffName: staffMorning.name, status: 'ok' }));
        });

        const timeTempEvening = getRandomTime(dateStr, 18, 22);
        temps.forEach(eq => {
           let temp = eq.type === 'congelacao' ? +(Math.random() * (-18 - -23) + -23).toFixed(1) : eq.type === 'quente' ? +(Math.random() * (85 - 66) + 66).toFixed(1) : +(Math.random() * (3.8 - 1.5) + 1.5).toFixed(1); 
           promises.push(addDoc(collection(db, 'temperature_logs'), { equipment: eq.name, equipmentId: eq.id, temperature: temp, correctiveAction: '', date: timeTempEvening, staffId: staffEvening.id, staffName: staffEvening.name, status: 'ok' }));
        });

        const timeOil = getRandomTime(dateStr, 14, 16);
        const staffOil = Math.random() > 0.5 ? staffMorning : staffEvening;
        fryers.forEach(fry => {
           if (daysSinceLastOilChange[fry.id] === undefined) daysSinceLastOilChange[fry.id] = Math.floor(Math.random() * 4); 
           daysSinceLastOilChange[fry.id]++;
           let evaluation = 'Bom'; let action = 'Nenhuma'; let polar = +(Math.random() * (22 - 12) + 12).toFixed(1); let status = 'ok';
           if (daysSinceLastOilChange[fry.id] >= 4) { evaluation = 'Substituir'; polar = +(Math.random() * (28 - 25) + 25).toFixed(1); action = 'Mudança de Óleo'; status = 'critical'; daysSinceLastOilChange[fry.id] = 0; }
           promises.push(addDoc(collection(db, 'oil_logs'), { equipment: fry.name, equipmentId: fry.id, evaluation, polarCompounds: polar, action, date: timeOil, staffId: staffOil.id, staffName: staffOil.name, status: status }));
        });

        const dayOfWeek = current.getDay();
        if (dayOfWeek === 1 || dayOfWeek === 3 || dayOfWeek === 5) {
           const timeGoods = getRandomTime(dateStr, 9, 11);
           const randomSup = supKeys[Math.floor(Math.random() * supKeys.length)];
           const productsList = suppliersData[randomSup] as any;
           for(let i=0; i<2; i++) {
              const randomProd = productsList[Math.floor(Math.random() * productsList.length)];
              let receiveTemp = randomProd.type === 'frozen' ? +(Math.random() * (-18 - -22) + -22).toFixed(1) : +(Math.random() * (4.0 - 1.0) + 1.0).toFixed(1);
              promises.push(addDoc(collection(db, 'goods_logs'), { date: timeGoods, supplier: randomSup, product: randomProd.name, batch: `L-${Math.floor(Math.random()*9000)+1000}`, temperature: receiveTemp, status: 'Aceite', correctiveAction: '', staffId: staffMorning.id, staffName: staffMorning.name, logType: 'ok' }));
           }
        }

        const areasServico = [{ name: 'Cozinha', tasks: ['Pavimentos (Diário)', 'Mesas de Trabalho (Diário)'] }, { name: 'Sala de Refeições', tasks: ['Pavimentos'] }];
        areasServico.forEach(area => {
           const timeClean = getRandomTime(dateStr, 20, 22);
           promises.push(addDoc(collection(db, 'cleaning_logs'), { date: timeClean, area: area.name, tasks: area.tasks, staffId: staffEvening.id, staffName: staffEvening.name }));
        });

        const areasWC = [
           { name: 'WC Homens', tasks: ['Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'] },
           { name: 'WC Senhoras', tasks: ['Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'] }
        ];
        areasWC.forEach(area => {
           const timeCleanTarde = getRandomTime(dateStr, 15, 16);
           promises.push(addDoc(collection(db, 'cleaning_logs'), { date: timeCleanTarde, area: area.name, tasks: area.tasks, staffId: staffMorning.id, staffName: staffMorning.name }));
           
           const hNoite = Math.random() > 0.5 ? 21 : 22;
           const mNoite = hNoite === 21 ? Math.floor(Math.random() * 30 + 30) : Math.floor(Math.random() * 31);
           const timeCleanNoite = `${dateStr}T${String(hNoite).padStart(2,'0')}:${String(mNoite).padStart(2,'0')}:00.000Z`;
           promises.push(addDoc(collection(db, 'cleaning_logs'), { date: timeCleanNoite, area: area.name, tasks: area.tasks, staffId: staffEvening.id, staffName: staffEvening.name }));
        });

        if (promises.length > 300) { await Promise.all(promises); promises.length = 0; }
        current.setDate(current.getDate() + 1);
      }
      if (promises.length > 0) await Promise.all(promises);
      
      await fetchDashboardData(); 
      setShowConfirmGen(false); setShowDevPanel(false);
      setSuccessMessage("O Histórico Completo de 2026 foi gerado com sucesso. Todos os dados estão agora disponíveis!");
      
    } catch(err: any) { setGenerationError(err.message || "Erro."); } finally { setIsGenerating(false); }
  };

  const handleRegisterClosedDay = async () => {
    setClosedError('');
    if (!closedDate || !closedStaffId || !closedPin) {
      setClosedError('Preencha a data, escolha o seu nome e insira o PIN.');
      return;
    }

    const staff = staffList.find(s => s.id === closedStaffId);
    if (!staff || staff.pin !== closedPin) {
      setClosedError('PIN incorreto. Tente novamente.');
      return;
    }

    setIsClosingDay(true);
    try {
      const promises = [];
      const eqSnap = await getDocs(collection(db, 'equipments'));
      const eqs = eqSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
      const temps = eqs.filter(e => e.type !== 'fritadeira');
      
      const dateMorning = `${closedDate}T10:00:00.000Z`;
      const dateEvening = `${closedDate}T20:00:00.000Z`;
      const msg = `ENCERRADO (${closedReason})`;

      temps.forEach(eq => {
        promises.push(addDoc(collection(db, 'temperature_logs'), { equipment: eq.name, equipmentId: eq.id, temperature: 0, correctiveAction: msg, date: dateMorning, staffId: staff.id, staffName: staff.name, status: 'ok' }));
        promises.push(addDoc(collection(db, 'temperature_logs'), { equipment: eq.name, equipmentId: eq.id, temperature: 0, correctiveAction: msg, date: dateEvening, staffId: staff.id, staffName: staff.name, status: 'ok' }));
      });

      const areas = ['WC Homens', 'WC Senhoras', 'Cozinha', 'Sala de Refeições'];
      areas.forEach(area => {
        promises.push(addDoc(collection(db, 'cleaning_logs'), { date: dateEvening, area: area, tasks: [msg], staffId: staff.id, staffName: staff.name }));
      });

      await Promise.all(promises);
      
      setShowClosedModal(false);
      setClosedDate(new Date().toISOString().split('T')[0]);
      setClosedReason('Encerramento Semanal');
      setClosedStaffId(''); setClosedPin('');
      
      await fetchDashboardData(); 
      setSuccessMessage(`O dia ${new Date(closedDate).toLocaleDateString('pt-PT')} foi marcado como Encerrado. O sistema assumiu as folgas nos PDFs e desativou os alertas!`);
      
    } catch (err) { setClosedError('Erro ao registar o encerramento da loja.'); } finally { setIsClosingDay(false); }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 relative">
      
      {successMessage && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-center">
            <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4"><CheckCircle2 size={40} /></div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Sucesso!</h3>
            <p className="text-sm text-slate-600 mb-6">{successMessage}</p>
            <button onClick={() => setSuccessMessage('')} className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold">Continuar</button>
          </div>
        </div>
      )}

      {showClosedModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2"><CalendarOff className="text-indigo-600"/> Marcar Dia Encerrado</h3>
              <button onClick={() => {setShowClosedModal(false); setClosedError('');}} className="text-slate-400 hover:bg-slate-100 p-1 rounded-full"><X size={20} /></button>
            </div>
            <p className="text-sm text-slate-500 mb-4">Isto irá preencher automaticamente os PDFs de Temperaturas e Limpezas desse dia com "Restaurante Encerrado" para a ASAE, e evitará os alertas vermelhos.</p>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Qual foi o dia? *</label>
                <input type="date" className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={closedDate} onChange={(e) => setClosedDate(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Motivo *</label>
                <select className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={closedReason} onChange={(e) => setClosedReason(e.target.value)}>
                  <option value="Encerramento Semanal">Encerramento Semanal</option>
                  <option value="Férias">Férias</option>
                  <option value="Feriado">Feriado / Tolerância</option>
                  <option value="Obras / Manutenção">Obras / Manutenção</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1 flex items-center gap-1"><UserCircle size={14}/> Quem assina?</label>
                  <select className="w-full p-2.5 border rounded-lg text-sm" value={closedStaffId} onChange={(e) => setClosedStaffId(e.target.value)}>
                    <option value="">Nome...</option>
                    {staffList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1 flex items-center gap-1"><KeyRound size={14}/> PIN</label>
                  <input type="password" maxLength={4} className="w-full p-2.5 border rounded-lg text-center tracking-widest font-mono" placeholder="••••" value={closedPin} onChange={(e) => setClosedPin(e.target.value)} />
                </div>
              </div>
            </div>

            {closedError && <p className="text-sm text-red-600 mt-4 bg-red-50 p-2 rounded flex items-center gap-2"><AlertCircle size={16}/> {closedError}</p>}
            
            <button onClick={handleRegisterClosedDay} disabled={isClosingDay} className="w-full mt-6 py-3 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700 disabled:opacity-50 flex justify-center items-center gap-2">
              {isClosingDay ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Preencher Histórico
            </button>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-lg max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-slate-900">Exportar PDF Individual</h3>
              <button onClick={() => {setShowModal(false); setExportError('');}} className="text-slate-400 hover:text-slate-600 bg-slate-100 p-1 rounded-full"><X size={20} /></button>
            </div>
            <p className="text-sm text-slate-500 mb-4">Selecione o equipamento do qual pretende imprimir a folha de registos deste mês.</p>
            <select className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none mb-4" value={selectedEq} onChange={(e) => setSelectedEq(e.target.value)}>
              <option value="">Selecione a máquina...</option>
              {equipments.map(eq => <option key={eq} value={eq}>{eq}</option>)}
            </select>
            {exportError && <p className="text-sm text-red-600 mb-4 flex items-center gap-1 bg-red-50 p-2 rounded"><AlertCircle size={16} /> {exportError}</p>}
            <button onClick={() => handleExportPDF('individual')} disabled={!selectedEq || isExportingIndividual} className="w-full py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 flex justify-center items-center gap-2">
              {isExportingIndividual ? <Loader2 size={18} className="animate-spin" /> : <Files size={18} />} Descarregar PDF
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div className="flex items-center gap-4">
          <img src="/logo.png" alt="Logótipo O Júnior" className="w-28 h-28 object-contain rounded-xl shadow-sm bg-white p-2 border border-slate-100" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900 cursor-pointer select-none" onClick={handleTitleClick} title="Menu secreto">Visão Geral</h1>
            <p className="text-slate-500">Resumo do estado HACCP do seu estabelecimento.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="bg-blue-500 p-3 rounded-lg text-white"><Thermometer size={24} /></div>
          <div><p className="text-sm text-slate-500 font-medium">Temperaturas Hoje</p><p className="text-2xl font-bold text-slate-900">{stats.temperaturas}</p></div>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="bg-amber-500 p-3 rounded-lg text-white"><Droplet size={24} /></div>
          <div><p className="text-sm text-slate-500 font-medium">Óleos Hoje</p><p className="text-2xl font-bold text-slate-900">{stats.oleos}</p></div>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="bg-emerald-500 p-3 rounded-lg text-white"><Package size={24} /></div>
          <div><p className="text-sm text-slate-500 font-medium">Entregas Hoje</p><p className="text-2xl font-bold text-slate-900">{stats.mercadorias}</p></div>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="bg-purple-500 p-3 rounded-lg text-white"><ClipboardCheck size={24} /></div>
          <div><p className="text-sm text-slate-500 font-medium">Limpezas Hoje</p><p className="text-2xl font-bold text-slate-900">{stats.limpezas}</p></div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Ações Rápidas</h2>
          
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
            <Link to="/temperaturas" className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-lg hover:bg-blue-50 transition-colors border border-slate-100 group shadow-sm"><Thermometer className="text-slate-400 group-hover:text-blue-500 mb-2" size={32} /><span className="text-sm font-medium text-slate-700 text-center">Registar Temp.</span></Link>
            <Link to="/oleos" className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-lg hover:bg-amber-50 transition-colors border border-slate-100 group shadow-sm"><Droplet className="text-slate-400 group-hover:text-amber-500 mb-2" size={32} /><span className="text-sm font-medium text-slate-700 text-center">Avaliar Óleo</span></Link>
            <Link to="/mercadorias" className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-lg hover:bg-emerald-50 transition-colors border border-slate-100 group shadow-sm"><Package className="text-slate-400 group-hover:text-emerald-500 mb-2" size={32} /><span className="text-sm font-medium text-slate-700 text-center">Receção Merc.</span></Link>
            <Link to="/limpezas" className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-lg hover:bg-purple-50 transition-colors border border-slate-100 group shadow-sm"><ClipboardCheck className="text-slate-400 group-hover:text-purple-500 mb-2" size={32} /><span className="text-sm font-medium text-slate-700 text-center">Plano Limpeza</span></Link>
            
            <button onClick={() => setShowClosedModal(true)} className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-lg hover:bg-indigo-50 transition-colors border border-slate-100 group shadow-sm">
              <CalendarOff className="text-slate-400 group-hover:text-indigo-500 mb-2" size={32} />
              <span className="text-sm font-medium text-slate-700 text-center">Dia Descanso</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2"><AlertTriangle className="text-red-500" size={20} /> Avisos Críticos</h2>
          <div className="space-y-4">
            {diasSemRegisto > 0 && diasSemRegisto !== 999 && (
              <div className="flex gap-3 items-start border-b border-slate-50 pb-3 animate-pulse">
                <div className="w-2 h-2 mt-2 rounded-full bg-red-600 shrink-0 shadow-[0_0_8px_rgba(220,38,38,0.8)]" />
                <div>
                  <p className="text-sm font-bold text-red-700 flex items-center gap-1"><Clock size={14}/> Faltam Registos Diários!</p>
                  <p className="text-sm text-slate-600 font-medium">Atenção: A equipa não regista temperaturas há {diasSemRegisto} dia(s).</p>
                </div>
              </div>
            )}
            {docsAExpirar.length > 0 && docsAExpirar.map((doc, i) => (
              <div key={i} className="flex gap-3 items-start border-b border-slate-50 pb-3">
                <div className={`w-2 h-2 mt-2 rounded-full shrink-0 ${doc.diffDays < 0 ? 'bg-red-600 animate-bounce' : 'bg-orange-500'}`} />
                <div>
                  <p className={`text-sm font-bold ${doc.diffDays < 0 ? 'text-red-700' : 'text-orange-700'} flex items-center gap-1`}><ShieldCheck size={14}/> Documento {doc.diffDays < 0 ? 'Caducado!' : 'a Expirar'}</p>
                  <p className="text-sm text-slate-600">O certificado de <strong>{doc.company} ({doc.type})</strong> {doc.diffDays < 0 ? ` expirou há ${Math.abs(doc.diffDays)} dias!` : ` expira daqui a ${doc.diffDays} dias.`}</p>
                </div>
              </div>
            ))}
            {stats.alertas > 0 && <div className="flex gap-3 items-start border-b border-slate-50 pb-3"><div className="w-2 h-2 mt-2 rounded-full bg-red-500 shrink-0" /><div><p className="text-sm font-bold text-red-700">Temperaturas</p><p className="text-sm text-slate-600">Teve {stats.alertas} registo(s) crítico(s) hoje.</p></div></div>}
            {stats.alertasOleos > 0 && <div className="flex gap-3 items-start border-b border-slate-50 pb-3"><div className="w-2 h-2 mt-2 rounded-full bg-amber-500 shrink-0" /><div><p className="text-sm font-bold text-amber-700">Óleo Degradado</p><p className="text-sm text-slate-600">Teve {stats.alertasOleos} avaliação(ões) crítica(s) de óleo hoje.</p></div></div>}
            {stats.alertas === 0 && diasSemRegisto === 0 && docsAExpirar.length === 0 && <p className="text-sm text-emerald-600 font-medium flex items-center gap-2"><ShieldCheck size={18} /> Tudo conforme e atualizado.</p>}
          </div>
        </div>
      </div>
      {showDevPanel && (
        <div className="mt-8 bg-slate-900 rounded-xl p-6 border border-slate-800 shadow-2xl animate-in fade-in slide-in-from-bottom-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
            <div>
              <h3 className="text-white font-bold text-lg flex items-center gap-2"><Wand2 className="text-blue-400" /> Ferramenta de Backoffice</h3>
              <p className="text-slate-400 text-sm mt-1">Pode gerar histórico automático ou apagar todos os registos da base de dados.</p>
              {generationError && <p className="text-red-400 text-sm mt-2">{generationError}</p>}
            </div>
            <div className="flex flex-col gap-2 shrink-0">
              {!showConfirmDelete ? (
                <button onClick={() => setShowConfirmDelete(true)} className="bg-slate-800 hover:bg-slate-700 text-red-400 px-4 py-2 rounded-lg font-bold flex items-center justify-center gap-2 text-sm"><Trash2 size={16} /> Limpar Histórico Atual</button>
              ) : (
                <div className="flex items-center gap-2 bg-red-900/30 p-2 rounded-lg border border-red-900">
                  <span className="text-red-400 font-medium text-xs px-2">Tem a certeza?</span>
                  <button onClick={() => setShowConfirmDelete(false)} className="bg-slate-700 text-white px-3 py-1 rounded-md text-xs">Cancelar</button>
                  <button onClick={handleClearDatabase} disabled={isDeleting} className="bg-red-600 text-white px-3 py-1 rounded-md text-xs font-bold disabled:opacity-50">Apagar Tudo</button>
                </div>
              )}
              {!showConfirmGen ? (
                <button onClick={() => setShowConfirmGen(true)} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-bold flex items-center justify-center gap-2 text-sm"><Wand2 size={16} /> Gerar Histórico Duplo (2026)</button>
              ) : (
                <div className="flex items-center gap-2 bg-slate-800 p-2 rounded-lg border border-blue-900">
                  <button onClick={() => setShowConfirmGen(false)} className="bg-slate-700 text-white px-3 py-1 rounded-md text-xs">Cancelar</button>
                  <button onClick={executeDataGeneration} disabled={isGenerating} className="bg-blue-600 text-white px-3 py-1 rounded-md text-xs font-bold disabled:opacity-50">Injetar Dados</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
