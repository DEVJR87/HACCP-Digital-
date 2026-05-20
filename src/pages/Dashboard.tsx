import { Thermometer, Droplet, Package, ClipboardCheck, AlertTriangle, Loader2, AlertCircle, Files, X, Wand2, Trash2, ShieldCheck, Clock, CheckCircle2, CalendarOff, KeyRound, UserCircle, Save, Search, Database, ArrowRight, CreditCard, Crown, ChevronLeft, Activity, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, deleteDoc, doc, orderBy, limit, updateDoc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { generateHACCPReportCombined, generateHACCPReportSingleEquipment, generateHACCPReportOils } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '../contexts/AuthContext';

export default function Dashboard() {
  const { trialDaysLeft, companyId, currentUser } = useAuth();

  const [isExportingCombined, setIsExportingCombined] = useState(false);
  const [isExportingIndividual, setIsExportingIndividual] = useState(false);
  const [isExportingOils, setIsExportingOils] = useState(false);
  const [exportError, setExportError] = useState('');
  
  const [showModal, setShowModal] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false); 
  
  const [equipments, setEquipments] = useState<string[]>([]);
  const [selectedEq, setSelectedEq] = useState('');

  const [devClickCount, setDevClickCount] = useState(0);
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [showConfirmGen, setShowConfirmGen] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [generationError, setGenerationError] = useState('');
  
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditResults, setAuditResults] = useState<string[] | null>(null);

  const [genStartDate, setGenStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7); 
    return d.toISOString().split('T')[0];
  });
  const [genEndDate, setGenEndDate] = useState(() => new Date().toISOString().split('T')[0]);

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

  const [now, setNow] = useState(new Date());

  const [stats, setStats] = useState({
    temperaturas: 0, alertas: 0, oleos: 0, alertasOleos: 0, mercadorias: 0, alertasMercadorias: 0, limpezas: 0
  });

  const [diasSemRegisto, setDiasSemRegisto] = useState<number>(0);
  const [diasSemLimpeza, setDiasSemLimpeza] = useState<number>(0);
  const [diasSemOleo, setDiasSemOleo] = useState<number>(0);
  const [docsAExpirar, setDocsAExpirar] = useState<any[]>([]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchDashboardData = async () => {
    if (!companyId) return;
    try {
      const todayStr = new Date().toLocaleDateString('pt-PT');
      
      const fetchStart = new Date();
      fetchStart.setDate(fetchStart.getDate() - 2); 
      const fetchStartIso = fetchStart.toISOString();
      
      // 1. TEMPERATURAS
      const qTemp = query(collection(db, 'temperature_logs'), where('companyId', '==', companyId), where('date', '>=', fetchStartIso));
      const snapTemp = await getDocs(qTemp);
      let countTemp = 0; let alertasTemp = 0; 
      snapTemp.forEach(d => { 
        if (new Date(d.data().date).toLocaleDateString('pt-PT') === todayStr) {
          countTemp++;
          if (d.data().status === 'critical') alertasTemp++; 
        }
      });

      // 2. ÓLEOS
      const qOil = query(collection(db, 'oil_logs'), where('companyId', '==', companyId), where('date', '>=', fetchStartIso));
      const snapOil = await getDocs(qOil);
      let countOil = 0; let alertasOil = 0; 
      snapOil.forEach(d => { 
        if (new Date(d.data().date).toLocaleDateString('pt-PT') === todayStr) {
          countOil++;
          if (d.data().status === 'critical') alertasOil++; 
        }
      });

      // 3. MERCADORIAS
      const qGoods = query(collection(db, 'goods_logs'), where('companyId', '==', companyId), where('date', '>=', fetchStartIso));
      const snapGoods = await getDocs(qGoods);
      let countGoods = 0; let alertasGoods = 0; 
      snapGoods.forEach(d => { 
        if (new Date(d.data().date).toLocaleDateString('pt-PT') === todayStr) {
          countGoods++;
          if (d.data().logType === 'critical') alertasGoods++; 
        }
      });

      // 4. LIMPEZAS
      const qClean = query(collection(db, 'cleaning_logs'), where('companyId', '==', companyId), where('date', '>=', fetchStartIso));
      const snapClean = await getDocs(qClean);
      let countClean = 0;
      snapClean.forEach(d => { 
        if (new Date(d.data().date).toLocaleDateString('pt-PT') === todayStr) {
          countClean++;
        }
      });

      setStats({ temperaturas: countTemp, alertas: alertasTemp, oleos: countOil, alertasOleos: alertasOil, mercadorias: countGoods, alertasMercadorias: alertasGoods, limpezas: countClean });

      const qEqs = query(collection(db, 'equipments'), where('companyId', '==', companyId));
      const snapEqs = await getDocs(qEqs);
      setEquipments(snapEqs.docs.map(d => d.data().name).sort());

      const qStaff = query(collection(db, 'staff'), where('companyId', '==', companyId));
      const staffSnap = await getDocs(qStaff);
      setStaffList(staffSnap.docs.map(d => ({ id: d.id, ...d.data() })));

      // CÁLCULO DE DIAS EM ATRASO (Temperaturas, Limpezas e Óleos)
      const qLastTemp = query(collection(db, 'temperature_logs'), where('companyId', '==', companyId), orderBy('date', 'desc'), limit(1));
      const snapLastTemp = await getDocs(qLastTemp);
      if (!snapLastTemp.empty) {
        const lastDateStr = new Date(snapLastTemp.docs[0].data().date).toLocaleDateString('pt-PT');
        const [lastD, lastM, lastY] = lastDateStr.split('/');
        const lastDateLocal = new Date(Number(lastY), Number(lastM) - 1, Number(lastD));
        const todayLocal = new Date(); todayLocal.setHours(0, 0, 0, 0);
        if (lastDateLocal.getTime() < todayLocal.getTime()) {
          setDiasSemRegisto(Math.floor((todayLocal.getTime() - lastDateLocal.getTime()) / (1000 * 60 * 60 * 24)));
        } else setDiasSemRegisto(0);
      } else setDiasSemRegisto(999);

      const qLastClean = query(collection(db, 'cleaning_logs'), where('companyId', '==', companyId), orderBy('date', 'desc'), limit(1));
      const snapLastClean = await getDocs(qLastClean);
      if (!snapLastClean.empty) {
        const lastDateStr = new Date(snapLastClean.docs[0].data().date).toLocaleDateString('pt-PT');
        const [lastD, lastM, lastY] = lastDateStr.split('/');
        const lastDateLocal = new Date(Number(lastY), Number(lastM) - 1, Number(lastD));
        const todayLocal = new Date(); todayLocal.setHours(0, 0, 0, 0);
        if (lastDateLocal.getTime() < todayLocal.getTime()) {
          setDiasSemLimpeza(Math.floor((todayLocal.getTime() - lastDateLocal.getTime()) / (1000 * 60 * 60 * 24)));
        } else setDiasSemLimpeza(0);
      } else setDiasSemLimpeza(999);

      const qLastOil = query(collection(db, 'oil_logs'), where('companyId', '==', companyId), orderBy('date', 'desc'), limit(1));
      const snapLastOil = await getDocs(qLastOil);
      if (!snapLastOil.empty) {
        const lastDateStr = new Date(snapLastOil.docs[0].data().date).toLocaleDateString('pt-PT');
        const [lastD, lastM, lastY] = lastDateStr.split('/');
        const lastDateLocal = new Date(Number(lastY), Number(lastM) - 1, Number(lastD));
        const todayLocal = new Date(); todayLocal.setHours(0, 0, 0, 0);
        if (lastDateLocal.getTime() < todayLocal.getTime()) {
          setDiasSemOleo(Math.floor((todayLocal.getTime() - lastDateLocal.getTime()) / (1000 * 60 * 60 * 24)));
        } else setDiasSemOleo(0);
      } else setDiasSemOleo(999);

      const qDocs = query(collection(db, 'external_services'), where('companyId', '==', companyId));
      const snapDocs = await getDocs(qDocs);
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

    } catch (error) { console.error("Erro no fetch do Dashboard:", error); }
  };

  useEffect(() => { fetchDashboardData(); }, [companyId]);

  const runAudit = async () => {
    setIsAuditing(true);
    setAuditResults(null);
    try {
      const yearStart = new Date(new Date().getFullYear(), 0, 1);
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(23, 59, 59, 999);

      const q = query(collection(db, 'temperature_logs'), where('companyId', '==', companyId), where('date', '>=', yearStart.toISOString()));
      const snap = await getDocs(q);
      
      const loggedDates = new Set<string>();
      snap.forEach(doc => {
        const dateStr = doc.data().date.split('T')[0];
        loggedDates.add(dateStr);
      });

      const missing: string[] = [];
      let curr = new Date(yearStart);
      curr.setHours(0,0,0,0);
      const end = new Date(yesterday);
      end.setHours(0,0,0,0);

      while (curr <= end) {
        const dStr = curr.toISOString().split('T')[0];
        if (!loggedDates.has(dStr)) {
          missing.push(dStr);
        }
        curr.setDate(curr.getDate() + 1);
      }

      if (missing.length === 0) {
        setAuditResults([]); 
        setIsAuditing(false);
        return;
      }

      const ranges = [];
      let tempStart = missing[0];
      let tempEnd = missing[0];

      for (let i = 1; i < missing.length; i++) {
        const currentD = new Date(missing[i]);
        const expectedD = new Date(tempEnd);
        expectedD.setDate(expectedD.getDate() + 1);

        if (currentD.getTime() === expectedD.getTime()) {
          tempEnd = missing[i];
        } else {
          if (tempStart === tempEnd) {
            ranges.push(new Date(tempStart).toLocaleDateString('pt-PT'));
          } else {
            ranges.push(`${new Date(tempStart).toLocaleDateString('pt-PT')} até ${new Date(tempEnd).toLocaleDateString('pt-PT')}`);
          }
          tempStart = missing[i];
          tempEnd = missing[i];
        }
      }
      if (tempStart === tempEnd) {
        ranges.push(new Date(tempStart).toLocaleDateString('pt-PT'));
      } else {
        ranges.push(`${new Date(tempStart).toLocaleDateString('pt-PT')} até ${new Date(tempEnd).toLocaleDateString('pt-PT')}`);
      }

      setAuditResults(ranges);
    } catch (err: any) {
      console.error("Erro na auditoria", err);
      setAuditResults(["Erro ao auditar a BD. Consulte a Consola (F12) se faltar o Índice."]);
    } finally {
      setIsAuditing(false);
    }
  };

  const handleExportPDF = async (type: 'combined' | 'individual' | 'oils') => {
    if (type === 'individual' && !selectedEq) { setExportError('Por favor, selecione um equipamento.'); return; }
    if (type === 'combined') setIsExportingCombined(true); else if (type === 'individual') setIsExportingIndividual(true); else setIsExportingOils(true);
    setExportError('');
    try {
      const now = new Date(); const start = startOfMonth(now).toISOString(); const end = endOfMonth(now).toISOString();
      if (type === 'oils') {
        const qOil = query(collection(db, 'oil_logs'), where('companyId', '==', companyId), where('date', '>=', start), where('date', '<=', end));
        const snapOil = await getDocs(qOil); const logsOil: any[] = [];
        snapOil.forEach(doc => logsOil.push({ id: doc.id, ...doc.data() }));
        logsOil.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        if (logsOil.length === 0) { setExportError("Não existem registos."); setIsExportingOils(false); return; }
        await generateHACCPReportOils(now, logsOil);
      } else {
        const qTemp = query(collection(db, 'temperature_logs'), where('companyId', '==', companyId), where('date', '>=', start), where('date', '<=', end));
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
    } catch (error: any) { 
      console.error(error);
      setExportError("Erro ao gerar PDF. Veja a Consola (F12) se for preciso criar o Índice."); 
    } finally { setIsExportingCombined(false); setIsExportingIndividual(false); setIsExportingOils(false); }
  };

  const handleClearDatabase = async () => {
    setIsDeleting(true);
    try {
      const collections = ['temperature_logs', 'oil_logs', 'goods_logs', 'cleaning_logs'];
      for (const colName of collections) {
        const qCol = query(collection(db, colName), where('companyId', '==', companyId));
        const snap = await getDocs(qCol);
        const promises = snap.docs.map(d => deleteDoc(doc(db, colName, d.id)));
        await Promise.all(promises);
      }
      await fetchDashboardData(); 
      setShowConfirmDelete(false); setShowDevPanel(false);
      setAuditResults(null);
      setSuccessMessage("Base de dados apagada com sucesso. Os números foram atualizados para zero!");
    } catch (error) { setGenerationError("Erro ao limpar a base de dados."); } finally { setIsDeleting(false); }
  };

  const executeDataGeneration = async () => {
    setIsGenerating(true); setGenerationError('');
    try {
      if (!genStartDate || !genEndDate) throw new Error("Selecione o intervalo de datas.");
      
      const startD = new Date(genStartDate); startD.setHours(0, 0, 0, 0);
      const endD = new Date(genEndDate); endD.setHours(23, 59, 59, 999);
      
      if (startD > endD) throw new Error("A data de início não pode ser superior à data de fim.");

      const staffSnap = await getDocs(query(collection(db, 'staff'), where('companyId', '==', companyId)));
      const staffList = staffSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
      if (staffList.length === 0) throw new Error("Crie pelo menos um funcionário.");

      const eqSnap = await getDocs(query(collection(db, 'equipments'), where('companyId', '==', companyId)));
      const equipments = eqSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
      const temps = equipments.filter(e => e.type !== 'fritadeira');
      const fryers = equipments.filter(e => e.type === 'fritadeira');

      const suppliersData = {
        "Coelho Dias": [{ name: "Batata pre frita congelada", type: "frozen" }, { name: "Pataniscas", type: "frozen" }, { name: "Red fish", type: "frozen" }],
        "Recheio": [{ name: "Salsicha fresca", type: "chilled" }, { name: "Picanha", type: "chilled" }, { name: "Batata doce congelada", type: "frozen" }]
      } as any;
      const supKeys = Object.keys(suppliersData);

      let current = new Date(startD); 
      const end = new Date(endD);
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
           promises.push(addDoc(collection(db, 'temperature_logs'), { companyId, equipment: eq.name, equipmentId: eq.id, temperature: temp, correctiveAction: '', date: timeTempMorning, staffId: staffMorning.id, staffName: staffMorning.name, status: 'ok' }));
        });

        const timeTempEvening = getRandomTime(dateStr, 18, 22);
        temps.forEach(eq => {
           let temp = eq.type === 'congelacao' ? +(Math.random() * (-18 - -23) + -23).toFixed(1) : eq.type === 'quente' ? +(Math.random() * (85 - 66) + 66).toFixed(1) : +(Math.random() * (3.8 - 1.5) + 1.5).toFixed(1); 
           promises.push(addDoc(collection(db, 'temperature_logs'), { companyId, equipment: eq.name, equipmentId: eq.id, temperature: temp, correctiveAction: '', date: timeTempEvening, staffId: staffEvening.id, staffName: staffEvening.name, status: 'ok' }));
        });

        const timeOil = getRandomTime(dateStr, 14, 16);
        const staffOil = Math.random() > 0.5 ? staffMorning : staffEvening;
        fryers.forEach(fry => {
           if (daysSinceLastOilChange[fry.id] === undefined) daysSinceLastOilChange[fry.id] = Math.floor(Math.random() * 4); 
           daysSinceLastOilChange[fry.id]++;
           let evaluation = 'Bom'; let action = 'Nenhuma'; let polar = +(Math.random() * (22 - 12) + 12).toFixed(1); let status = 'ok';
           if (daysSinceLastOilChange[fry.id] >= 4) { evaluation = 'Substituir'; polar = +(Math.random() * (28 - 25) + 25).toFixed(1); action = 'Mudança de Óleo'; status = 'critical'; daysSinceLastOilChange[fry.id] = 0; }
           promises.push(addDoc(collection(db, 'oil_logs'), { companyId, equipment: fry.name, equipmentId: fry.id, evaluation, polarCompounds: polar, action, date: timeOil, staffId: staffOil.id, staffName: staffOil.name, status: status }));
        });

        const dayOfWeek = current.getDay();
        if (dayOfWeek === 1 || dayOfWeek === 3 || dayOfWeek === 5) {
           const timeGoods = getRandomTime(dateStr, 9, 11);
           const randomSup = supKeys[Math.floor(Math.random() * supKeys.length)];
           const productsList = suppliersData[randomSup] as any;
           for(let i=0; i<2; i++) {
              const randomProd = productsList[Math.floor(Math.random() * productsList.length)];
              let receiveTemp = randomProd.type === 'frozen' ? +(Math.random() * (-18 - -22) + -22).toFixed(1) : +(Math.random() * (4.0 - 1.0) + 1.0).toFixed(1);
              promises.push(addDoc(collection(db, 'goods_logs'), { companyId, date: timeGoods, supplier: randomSup, product: randomProd.name, batch: `L-${Math.floor(Math.random()*9000)+1000}`, temperature: receiveTemp, status: 'Aceite', correctiveAction: '', staffId: staffMorning.id, staffName: staffMorning.name, logType: 'ok' }));
           }
        }

        const areasServico = [{ name: 'Cozinha', tasks: ['Pavimentos (Diário)', 'Mesas de Trabalho (Diário)'] }, { name: 'Sala de Refeições', tasks: ['Pavimentos'] }];
        areasServico.forEach(area => {
           const timeClean = getRandomTime(dateStr, 20, 22);
           promises.push(addDoc(collection(db, 'cleaning_logs'), { companyId, date: timeClean, area: area.name, tasks: area.tasks, staffId: staffEvening.id, staffName: staffEvening.name }));
        });

        const areasWC = [
           { name: 'WC Homens', tasks: ['Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'] },
           { name: 'WC Senhoras', tasks: ['Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'] }
        ];
        areasWC.forEach(area => {
           const timeCleanTarde = getRandomTime(dateStr, 15, 16);
           promises.push(addDoc(collection(db, 'cleaning_logs'), { companyId, date: timeCleanTarde, area: area.name, tasks: area.tasks, staffId: staffMorning.id, staffName: staffMorning.name }));
           
           const hNoite = Math.random() > 0.5 ? 21 : 22;
           const mNoite = hNoite === 21 ? Math.floor(Math.random() * 30 + 30) : Math.floor(Math.random() * 31);
           const timeCleanNoite = `${dateStr}T${String(hNoite).padStart(2,'0')}:${String(mNoite).padStart(2,'0')}:00.000Z`;
           promises.push(addDoc(collection(db, 'cleaning_logs'), { companyId, date: timeCleanNoite, area: area.name, tasks: area.tasks, staffId: staffEvening.id, staffName: staffEvening.name }));
        });

        if (promises.length > 300) { await Promise.all(promises); promises.length = 0; }
        current.setDate(current.getDate() + 1);
      }
      if (promises.length > 0) await Promise.all(promises);
      
      await fetchDashboardData(); 
      setShowConfirmGen(false); setShowDevPanel(false);
      setAuditResults(null);
      setSuccessMessage("O Histórico do período selecionado foi gerado com sucesso!");
      
    } catch(err: any) { setGenerationError(err.message || "Erro."); } finally { setIsGenerating(false); }
  };

  const handleRegisterClosedDay = async () => {
    setClosedError('');
    if (!closedDate || !closedStaffId || !closedPin) {
      setClosedError('Preencha a data, escolha o seu nome e insira o PIN.');
      return;
    }

    const staff = staffList.find(s => s.id === closedStaffId);
    if (!staff) {
      setClosedError('Escolha um funcionário.');
      return;
    }

    let isPinCorrect = false;
    // Tenta primeiro ver se o PIN antigo ainda está disponível
    if (staff.pin && staff.pin === closedPin) {
      isPinCorrect = true;
    } else {
      // Se não, vai validar ao Cofre Secreto do Firebase!
      const authDoc = await getDoc(doc(db, 'staff', staff.id, 'private', 'auth'));
      if (authDoc.exists() && authDoc.data().pin === closedPin) {
        isPinCorrect = true;
      }
    }

    if (!isPinCorrect) {
      setClosedError('PIN incorreto. Tente novamente.');
      return;
    }

    setIsClosingDay(true);
    try {
      const promises = [];
      const eqSnap = await getDocs(query(collection(db, 'equipments'), where('companyId', '==', companyId)));
      const eqs = eqSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
      const temps = eqs.filter(e => e.type !== 'fritadeira');
      
      const dateMorning = `${closedDate}T10:00:00.000Z`;
      const dateEvening = `${closedDate}T20:00:00.000Z`;
      const msg = `ENCERRADO (${closedReason})`;

      temps.forEach(eq => {
        promises.push(addDoc(collection(db, 'temperature_logs'), { companyId, equipment: eq.name, equipmentId: eq.id, temperature: 0, correctiveAction: msg, date: dateMorning, staffId: staff.id, staffName: staff.name, status: 'ok' }));
        promises.push(addDoc(collection(db, 'temperature_logs'), { companyId, equipment: eq.name, equipmentId: eq.id, temperature: 0, correctiveAction: msg, date: dateEvening, staffId: staff.id, staffName: staff.name, status: 'ok' }));
      });

      const areas = ['WC Homens', 'WC Senhoras', 'Cozinha', 'Sala de Refeições'];
      areas.forEach(area => {
        promises.push(addDoc(collection(db, 'cleaning_logs'), { companyId, date: dateEvening, area: area, tasks: [msg], staffId: staff.id, staffName: staff.name }));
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

  const formattedDate = now.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const capitalizedDate = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);

  // --- CÁLCULO DO HEALTH SCORE COM RIGOR ASAE ---
  let healthScore = 100;
  if (diasSemRegisto > 0 && diasSemRegisto !== 999) healthScore -= (diasSemRegisto * 15);
  if (diasSemLimpeza > 0 && diasSemLimpeza !== 999) healthScore -= (diasSemLimpeza * 15);
  if (diasSemOleo >= 3 && diasSemOleo !== 999) healthScore -= (diasSemOleo * 10);
  healthScore -= (stats.alertas * 10);
  healthScore -= (stats.alertasOleos * 10);
  healthScore -= (docsAExpirar.filter(d => d.diffDays < 0).length * 20); 
  healthScore = Math.max(0, healthScore); // Não deixa ir abaixo de 0
  
  let healthColor = 'text-emerald-500';
  let healthBg = 'bg-emerald-50';
  let healthBorder = 'border-emerald-100';
  let healthText = 'Sistema Saudável';
  let HealthIcon = CheckCircle2;
  
  if (healthScore < 50) { 
    healthColor = 'text-red-500'; healthBg = 'bg-red-50'; healthBorder = 'border-red-100'; healthText = 'Risco Crítico'; HealthIcon = AlertTriangle;
  } else if (healthScore < 90) { 
    healthColor = 'text-amber-500'; healthBg = 'bg-amber-50'; healthBorder = 'border-amber-100'; healthText = 'Atenção Necessária'; HealthIcon = AlertCircle;
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 relative animate-in fade-in duration-500">
      
      {/* O BANNER DE 7 DIAS GRÁTIS */}
      {trialDaysLeft !== null && trialDaysLeft <= 7 && companyId !== 'master_junior' && (
        <div className="bg-gradient-to-r from-amber-500 to-orange-600 rounded-xl shadow-lg p-5 mb-2 flex flex-col sm:flex-row items-center justify-between gap-4 border border-orange-500 animate-in fade-in slide-in-from-top-4 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
          <div className="flex items-center gap-3 relative z-10">
            <div className="bg-white/20 p-3 rounded-xl text-white shadow-inner">
              <AlertTriangle size={28} className="animate-pulse" />
            </div>
            <div>
              <h3 className="text-white font-black text-lg sm:text-xl drop-shadow-sm flex items-center gap-2">
                Atenção: O seu período de teste termina em {trialDaysLeft} {trialDaysLeft === 1 ? 'dia' : 'dias'}
              </h3>
              <p className="text-orange-50 font-medium text-sm drop-shadow-sm mt-0.5">Garanta o acesso sem interrupções. Continue a proteger o seu negócio e a evitar multas.</p>
            </div>
          </div>
          <button onClick={() => setShowUpgradeModal(true)} className="relative z-10 bg-white text-orange-600 hover:bg-orange-50 px-6 py-3 rounded-xl font-black shadow-xl hover:shadow-[0_0_20px_rgba(255,255,255,0.3)] transition-all whitespace-nowrap flex items-center gap-2 hover:-translate-y-0.5 border border-white/50">
            Ver Planos Premium <ArrowRight size={18} className="stroke-[3]" />
          </button>
        </div>
      )}

      {/* NOVO MODAL PREMIUM: JANELA DE PAGAMENTO E PLANOS */}
      {showUpgradeModal && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in duration-300" onClick={() => setShowUpgradeModal(false)}>
          <div className="bg-white rounded-[2.5rem] shadow-[0_0_80px_rgba(0,0,0,0.5)] max-w-6xl w-full max-h-[95vh] overflow-y-auto relative p-6 sm:p-12 text-center border border-slate-100" onClick={e => e.stopPropagation()}>
            <button onClick={() => setShowUpgradeModal(false)} className="absolute top-6 right-6 sm:top-10 sm:right-10 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 p-3 rounded-full transition-all z-[110]">
              <X size={28} />
            </button>

            <div className="inline-flex items-center justify-center p-4 bg-amber-400 rounded-3xl mb-6 shadow-xl shadow-amber-200/50 text-slate-900">
              <ShieldCheck size={40} />
            </div>
            <h2 className="text-3xl sm:text-5xl font-black text-slate-900 mb-4 tracking-tight">Faça o Upgrade para Premium</h2>
            <p className="text-slate-500 mb-12 max-w-2xl mx-auto text-lg leading-relaxed">Liberte todo o potencial do seu restaurante. HACCP 100% digital, sem falhas e à prova de multas.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12 text-left">
              {/* PLANO MENSAL */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 flex flex-col hover:border-slate-300 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group shadow-sm">
                <h3 className="text-slate-800 font-bold text-xl mb-2">Mensal</h3>
                <div className="flex items-baseline gap-1 mb-8">
                  <span className="text-4xl font-black text-slate-900">29,90€</span>
                  <span className="text-slate-500 font-medium">/mês</span>
                </div>
                <ul className="space-y-3 mb-8 flex-1 text-slate-600 text-sm">
                  <li className="flex gap-2 font-medium"><CheckCircle2 size={18} className="text-blue-500 shrink-0"/> Registos Ilimitados</li>
                  <li className="flex gap-2 font-medium"><CheckCircle2 size={18} className="text-blue-500 shrink-0"/> PDFs Automáticos</li>
                </ul>
              </div>

              {/* PLANO TRIMESTRAL */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 flex flex-col hover:border-slate-300 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group shadow-sm">
                <h3 className="text-slate-800 font-bold text-xl mb-2">Trimestral</h3>
                <div className="flex items-baseline gap-1 mb-8">
                  <span className="text-4xl font-black text-slate-900">79,90€</span>
                  <span className="text-slate-500 font-medium">/trim</span>
                </div>
                <ul className="space-y-3 mb-8 flex-1 text-slate-600 text-sm">
                  <li className="flex gap-2 font-medium"><CheckCircle2 size={18} className="text-blue-500 shrink-0"/> Registos Ilimitados</li>
                  <li className="flex gap-2 font-medium"><CheckCircle2 size={18} className="text-blue-500 shrink-0"/> PDFs Automáticos</li>
                </ul>
              </div>

              {/* PLANO ANUAL */}
              <div className="bg-gradient-to-b from-blue-50 to-white p-6 rounded-3xl border-2 border-blue-600 flex flex-col relative ring-8 ring-blue-600/10 shadow-2xl transform lg:scale-105 z-10">
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[10px] font-black px-4 py-1.5 rounded-full uppercase tracking-widest shadow-md">Mais Escolhido</div>
                <h3 className="text-slate-900 font-bold text-xl mb-2 mt-2">Anual</h3>
                <div className="flex items-baseline gap-1 mb-2">
                  <span className="text-5xl font-black text-blue-600">329,90€</span>
                  <span className="text-slate-500 font-medium">/ano</span>
                </div>
                <div className="text-[10px] bg-amber-100 text-amber-800 font-black px-3 py-1.5 rounded-lg mb-6 w-max border border-amber-200">Oferta Imediata</div>
                <ul className="space-y-4 mb-8 flex-1 text-slate-700 text-sm font-medium">
                  <li className="flex gap-2"><CheckCircle2 size={18} className="text-blue-600 shrink-0"/> Suporte VIP prioritário</li>
                  <li className="flex gap-2"><CheckCircle2 size={18} className="text-blue-600 shrink-0"/> Registos Ilimitados</li>
                  <li className="flex gap-2"><CheckCircle2 size={18} className="text-blue-600 shrink-0"/> Exportação PDF ASAE</li>
                </ul>
              </div>

              {/* PLANO VITALÍCIO */}
              <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6 rounded-3xl border border-slate-700 flex flex-col relative overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.3)] hover:shadow-[0_15px_50px_rgba(251,191,36,0.15)] transition-all duration-300">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-400/10 rounded-bl-full blur-xl"></div>
                <h3 className="text-white font-bold text-xl mb-2 flex items-center gap-2 relative z-10"><Crown size={20} className="text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.5)]"/> Vitalício</h3>
                <div className="flex items-baseline gap-1 mb-8 relative z-10">
                  <span className="text-4xl font-black text-white">1490€</span>
                  <span className="text-slate-400 font-medium">/único</span>
                </div>
                <ul className="space-y-3 mb-8 flex-1 text-slate-300 text-sm relative z-10">
                  <li className="flex gap-2"><CheckCircle2 size={18} className="text-amber-400 shrink-0"/> Sem Mensalidades</li>
                  <li className="flex gap-2"><CheckCircle2 size={18} className="text-amber-400 shrink-0"/> Atualizações Infinitas</li>
                  <li className="flex gap-2"><CheckCircle2 size={18} className="text-amber-400 shrink-0"/> Destaque no Suporte</li>
                </ul>
              </div>
            </div>

            <div className="bg-slate-900 p-8 sm:p-10 rounded-[2.5rem] text-left text-white max-w-4xl mx-auto shadow-2xl relative overflow-hidden mb-12">
              <div className="absolute top-0 left-0 w-2 bg-amber-400 h-full"></div>
              <h4 className="font-bold flex items-center gap-3 mb-8 text-amber-400 text-xl"><CreditCard size={28}/> Como ativar a sua conta Premium:</h4>
              <ol className="space-y-6 text-lg text-slate-300">
                <li className="flex items-start gap-4">
                  <span className="text-slate-500 font-black text-2xl mt-[-4px]">1.</span> 
                  <span>Efetue o pagamento por <strong>MBWay</strong> para o número: <span className="bg-slate-800 text-amber-400 font-mono font-bold px-4 py-2 rounded-xl border border-slate-700 ml-2 shadow-inner tracking-widest">964 634 672</span></span>
                </li>
                <li className="flex items-start gap-4">
                  <span className="text-slate-500 font-black text-2xl mt-[-4px]">2.</span> 
                  <span>Envie o comprovativo pelo WhatsApp com o email: <strong className="bg-slate-800 text-white px-3 py-1 rounded-lg border border-slate-700">{currentUser?.email}</strong></span>
                </li>
              </ol>
            </div>

            <div className="flex flex-col items-center gap-6 mt-8">
              <button onClick={() => setShowUpgradeModal(false)} className="flex items-center gap-2 text-slate-500 hover:text-slate-900 font-bold transition-colors text-lg bg-slate-100 px-8 py-4 rounded-2xl hover:bg-slate-200">
                <ChevronLeft size={24} /> Voltar ao Dashboard
              </button>
              <p className="text-xs font-bold text-slate-400 tracking-widest uppercase">Sistema desenvolvido por JuniorDev - Todos os direitos reservados.</p>
            </div>
          </div>
        </div>
      )}
      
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

      {/* CABEÇALHO COM O RELÓGIO PREMIUM */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-6">
        <div className="flex items-center gap-4">
          <img src="/logo.png" alt="Logótipo O Júnior" className="w-28 h-28 object-contain rounded-xl shadow-sm bg-white p-2 border border-slate-100" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900 cursor-pointer select-none" onClick={handleTitleClick}>Visão Geral</h1>
            <p className="text-slate-500">Resumo do estado HACCP do seu estabelecimento.</p>
          </div>
        </div>
        
        <div className="bg-slate-900 text-white px-6 py-3.5 rounded-2xl shadow-xl border border-slate-800 flex flex-col items-center sm:items-end w-full sm:w-auto transform hover:scale-105 transition-transform duration-300 ease-out">
          <div className="text-3xl font-black font-mono tracking-widest text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]">
            {now.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
          <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1.5 border-t border-slate-700/50 pt-1.5 w-full text-center sm:text-right">
            {capitalizedDate}
          </div>
        </div>
      </div>

      {/* CARTOES ESTATÍSTICAS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-5 hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 bg-blue-50 w-24 h-24 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out"></div>
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 p-4 rounded-xl text-white relative z-10 shadow-md shadow-blue-500/20"><Thermometer size={28} /></div>
          <div className="relative z-10">
            <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-1">Temperaturas Hoje</p>
            <p className="text-3xl font-black text-slate-900">{stats.temperaturas}</p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-5 hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 bg-amber-50 w-24 h-24 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out"></div>
          <div className="bg-gradient-to-br from-amber-400 to-amber-500 p-4 rounded-xl text-white relative z-10 shadow-md shadow-amber-500/20"><Droplet size={28} /></div>
          <div className="relative z-10">
            <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-1">Óleos Hoje</p>
            <p className="text-3xl font-black text-slate-900">{stats.oleos}</p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-5 hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 bg-emerald-50 w-24 h-24 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out"></div>
          <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 p-4 rounded-xl text-white relative z-10 shadow-md shadow-emerald-500/20"><Package size={28} /></div>
          <div className="relative z-10">
            <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-1">Entregas Hoje</p>
            <p className="text-3xl font-black text-slate-900">{stats.mercadorias}</p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-5 hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 bg-purple-50 w-24 h-24 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out"></div>
          <div className="bg-gradient-to-br from-purple-500 to-purple-600 p-4 rounded-xl text-white relative z-10 shadow-md shadow-purple-500/20"><ClipboardCheck size={28} /></div>
          <div className="relative z-10">
            <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-1">Limpezas Hoje</p>
            <p className="text-3xl font-black text-slate-900">{stats.limpezas}</p>
          </div>
        </div>
      </div>

      {/* BLOCO CENTRAL: AÇÕES E AVISOS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* AÇÕES RÁPIDAS */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">Ações Rápidas</h2>
          
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
            <Link to="/temperaturas" className="flex flex-col items-center justify-center p-5 bg-white rounded-2xl hover:bg-blue-50 transition-all border border-slate-100 group shadow-sm hover:shadow-md hover:border-blue-200 transform hover:-translate-y-1">
              <div className="bg-blue-50 p-3 rounded-full mb-3 group-hover:bg-blue-100 transition-colors"><Thermometer className="text-blue-500" size={28} /></div>
              <span className="text-sm font-bold text-slate-700 text-center group-hover:text-blue-700">Registar Temp.</span>
            </Link>
            
            <Link to="/oleos" className="flex flex-col items-center justify-center p-5 bg-white rounded-2xl hover:bg-amber-50 transition-all border border-slate-100 group shadow-sm hover:shadow-md hover:border-amber-200 transform hover:-translate-y-1">
              <div className="bg-amber-50 p-3 rounded-full mb-3 group-hover:bg-amber-100 transition-colors"><Droplet className="text-amber-500" size={28} /></div>
              <span className="text-sm font-bold text-slate-700 text-center group-hover:text-amber-700">Avaliar Óleo</span>
            </Link>
            
            <Link to="/mercadorias" className="flex flex-col items-center justify-center p-5 bg-white rounded-2xl hover:bg-emerald-50 transition-all border border-slate-100 group shadow-sm hover:shadow-md hover:border-emerald-200 transform hover:-translate-y-1">
              <div className="bg-emerald-50 p-3 rounded-full mb-3 group-hover:bg-emerald-100 transition-colors"><Package className="text-emerald-500" size={28} /></div>
              <span className="text-sm font-bold text-slate-700 text-center group-hover:text-emerald-700">Receção Merc.</span>
            </Link>
            
            <Link to="/limpezas" className="flex flex-col items-center justify-center p-5 bg-white rounded-2xl hover:bg-purple-50 transition-all border border-slate-100 group shadow-sm hover:shadow-md hover:border-purple-200 transform hover:-translate-y-1">
              <div className="bg-purple-50 p-3 rounded-full mb-3 group-hover:bg-purple-100 transition-colors"><ClipboardCheck className="text-purple-500" size={28} /></div>
              <span className="text-sm font-bold text-slate-700 text-center group-hover:text-purple-700">Plano Limpeza</span>
            </Link>
            
            <button onClick={() => setShowClosedModal(true)} className="flex flex-col items-center justify-center p-5 bg-white rounded-2xl hover:bg-indigo-50 transition-all border border-slate-100 group shadow-sm hover:shadow-md hover:border-indigo-200 transform hover:-translate-y-1 w-full">
              <div className="bg-indigo-50 p-3 rounded-full mb-3 group-hover:bg-indigo-100 transition-colors"><CalendarOff className="text-indigo-500" size={28} /></div>
              <span className="text-sm font-bold text-slate-700 text-center group-hover:text-indigo-700">Dia Descanso</span>
            </button>
          </div>
        </div>

        {/* AVISOS CRÍTICOS (FALHAS DO DIA A DIA) */}
        <div className="bg-white rounded-2xl shadow-sm border border-red-100 p-6 relative overflow-hidden flex flex-col">
          <div className="absolute top-0 left-0 w-1.5 h-full bg-gradient-to-b from-red-400 to-red-600"></div>
          <h2 className="text-lg font-bold text-slate-900 mb-5 flex items-center gap-2 ml-2">
            <AlertTriangle className="text-red-500 animate-pulse" size={22} /> Avisos Críticos (Diários)
          </h2>
          
          <div className="space-y-4 ml-2 flex-1">
            {diasSemRegisto > 0 && diasSemRegisto !== 999 && (
              <div className="flex gap-3 items-start border-b border-slate-50 pb-3">
                <div className="w-2 h-2 mt-2.5 rounded-full bg-red-600 shrink-0 shadow-[0_0_8px_rgba(220,38,38,0.8)] animate-ping" />
                <div>
                  <p className="text-sm font-bold text-red-700 flex items-center gap-1"><Clock size={14}/> Faltam Registos Diários!</p>
                  <p className="text-sm text-slate-600 font-medium">A equipa não regista temperaturas há {diasSemRegisto} dia(s).</p>
                </div>
              </div>
            )}
            
            {diasSemLimpeza > 0 && diasSemLimpeza !== 999 && (
              <div className="flex gap-3 items-start border-b border-slate-50 pb-3">
                <div className="w-2 h-2 mt-2.5 rounded-full bg-purple-600 shrink-0 shadow-[0_0_8px_rgba(147,51,234,0.8)] animate-ping" />
                <div>
                  <p className="text-sm font-bold text-purple-700 flex items-center gap-1"><ClipboardCheck size={14}/> Falta de Limpezas!</p>
                  <p className="text-sm text-slate-600 font-medium">A equipa não regista limpezas há {diasSemLimpeza} dia(s).</p>
                </div>
              </div>
            )}
            
            {diasSemOleo >= 3 && diasSemOleo !== 999 && (
              <div className="flex gap-3 items-start border-b border-slate-50 pb-3">
                <div className="w-2 h-2 mt-2.5 rounded-full bg-amber-600 shrink-0 shadow-[0_0_8px_rgba(217,119,6,0.8)] animate-ping" />
                <div>
                  <p className="text-sm font-bold text-amber-700 flex items-center gap-1"><Droplet size={14}/> Avaliação de Óleo Atrasada!</p>
                  <p className="text-sm text-slate-600 font-medium">A qualidade dos óleos não é vista há {diasSemOleo} dia(s).</p>
                </div>
              </div>
            )}

            {stats.alertas > 0 && (
              <div className="flex gap-3 items-start border-b border-slate-50 pb-3">
                <div className="w-2 h-2 mt-2.5 rounded-full bg-red-500 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-red-700">Temperaturas</p>
                  <p className="text-sm text-slate-600">Teve {stats.alertas} registo(s) crítico(s) hoje.</p>
                </div>
              </div>
            )}
            {stats.alertasOleos > 0 && (
              <div className="flex gap-3 items-start border-b border-slate-50 pb-3">
                <div className="w-2 h-2 mt-2.5 rounded-full bg-amber-500 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-amber-700">Óleo Degradado</p>
                  <p className="text-sm text-slate-600">Teve {stats.alertasOleos} avaliação(ões) crítica(s) de óleo hoje.</p>
                </div>
              </div>
            )}
            
            {stats.alertas === 0 && stats.alertasOleos === 0 && diasSemRegisto === 0 && diasSemLimpeza === 0 && (diasSemOleo < 3 || diasSemOleo === 999) && (
              <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100 flex items-center gap-3 h-full">
                <ShieldCheck size={24} className="text-emerald-500" /> 
                <p className="text-sm text-emerald-700 font-bold">Sem falhas registadas hoje. Bom trabalho!</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* NOVO BLOCO: AS 4 IDEIAS DE LUXO DA ASAE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        
        {/* IDEIA 1 & 2: MANIFESTO LEGAL E RESPONSÁVEL */}
        <div className="bg-slate-900 rounded-2xl shadow-xl border border-slate-800 p-6 text-white relative overflow-hidden flex flex-col justify-between">
          <div className="absolute -right-10 -top-10 text-slate-800 opacity-50"><ShieldCheck size={150} /></div>
          
          <div className="relative z-10 mb-6">
            <h3 className="text-lg font-black text-amber-400 mb-3 flex items-center gap-2"><ShieldCheck size={20} /> Política de Segurança</h3>
            <p className="text-sm text-slate-300 font-medium leading-relaxed italic">
              "Sistema Integrado de Autocontrolo (HACCP) desenvolvido em estrita conformidade com o Art. 5º do Reg. (CE) 852/2004 e Reg. (CE) 178/2002. Garantimos a rastreabilidade total e monitorização contínua."
            </p>
          </div>
          
          <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700/50 relative z-10 mt-auto">
            <p className="text-xs text-slate-400 uppercase tracking-widest font-bold mb-1">Responsável HACCP</p>
            <p className="text-sm font-bold text-white flex items-center gap-2"><UserCircle size={16} className="text-blue-400" /> {currentUser?.email}</p>
          </div>
        </div>

        {/* IDEIA 3: TERMÓMETRO DE SAÚDE (HEALTH SCORE) */}
        <div className={`rounded-2xl shadow-sm border p-6 flex flex-col items-center justify-center text-center transition-colors ${healthBg} ${healthBorder}`}>
          <h3 className={`text-sm font-bold uppercase tracking-widest mb-4 ${healthColor}`}>Índice de Conformidade</h3>
          
          <div className="relative w-32 h-32 mb-4">
            {/* Círculo de Fundo */}
            <svg className="w-full h-full" viewBox="0 0 36 36">
              <path className="text-slate-200/50" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="3" />
              {/* Círculo de Progresso */}
              <path className={healthColor} strokeDasharray={`${healthScore}, 100`} d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`text-3xl font-black ${healthColor}`}>{healthScore}%</span>
            </div>
          </div>
          
          <p className={`font-bold flex items-center gap-1.5 ${healthColor}`}>
            <HealthIcon size={18} /> {healthText}
          </p>
        </div>

        {/* IDEIA 4: PRÉ-REQUISITOS (DOCUMENTOS E CERTIFICADOS) */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col h-full">
          <h2 className="text-lg font-bold text-slate-900 mb-5 flex items-center gap-2">
            <FileText className="text-indigo-500" size={22} /> Controlo de Pré-Requisitos
          </h2>
          
          <div className="space-y-4 flex-1 overflow-y-auto pr-2 custom-scrollbar">
            {docsAExpirar.length === 0 ? (
              <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 flex items-center justify-center h-full text-center">
                <div>
                  <CheckCircle2 size={32} className="text-indigo-400 mx-auto mb-2" /> 
                  <p className="text-sm text-indigo-700 font-bold">Todos os certificados e visitas externas estão em dia.</p>
                </div>
              </div>
            ) : (
              docsAExpirar.map((doc, i) => (
                <div key={i} className="flex gap-3 items-start border-b border-slate-50 pb-3">
                  <div className={`w-2 h-2 mt-2.5 rounded-full shrink-0 ${doc.diffDays < 0 ? 'bg-red-600 animate-bounce' : 'bg-orange-500'}`} />
                  <div>
                    <p className={`text-sm font-bold ${doc.diffDays < 0 ? 'text-red-700' : 'text-orange-600'} flex items-center gap-1`}>
                      <ShieldCheck size={14}/> Documento {doc.diffDays < 0 ? 'Caducado!' : 'a Expirar'}
                    </p>
                    <p className="text-sm text-slate-600 leading-tight mt-1">
                      <strong>{doc.company} ({doc.type})</strong> 
                      {doc.diffDays < 0 ? ` expirou há ${Math.abs(doc.diffDays)} dias.` : ` expira daqui a ${doc.diffDays} dias.`}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
          
          <Link to="/pragas" className="mt-4 text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center justify-center gap-1 pt-4 border-t border-slate-100 transition-colors">
            Gerir Arquivo Digital <ArrowRight size={14}/>
          </Link>
        </div>

      </div>

      {/* DEV PANEL SECRETO */}
      {showDevPanel && (
        <div className="mt-8 bg-slate-900 rounded-2xl p-6 md:p-8 border border-slate-800 shadow-2xl animate-in fade-in slide-in-from-bottom-4 relative overflow-hidden">
          <div className="absolute right-0 top-0 opacity-5"><Database size={200}/></div>
          <div className="flex flex-col xl:flex-row items-start justify-between gap-6 relative z-10">
            <div className="w-full xl:w-auto">
              <h3 className="text-white font-black text-xl flex items-center gap-3 mb-2"><Wand2 className="text-blue-400" /> Ferramenta de Backoffice</h3>
              <p className="text-slate-400 text-sm mb-6">Gira o histórico automático ou faça auditorias à base de dados de forma segura.</p>
              
              <div className="flex flex-wrap gap-3">
                <button onClick={runAudit} disabled={isAuditing} className="bg-slate-800 hover:bg-slate-700 text-emerald-400 px-5 py-3 rounded-xl font-bold flex items-center gap-2 text-sm transition-colors border border-slate-700 shadow-md">
                  {isAuditing ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
                  Auditar Falhas (Este Ano)
                </button>
              </div>

              {auditResults !== null && (
                <div className="mt-6 bg-slate-950 p-5 rounded-xl border border-slate-800 max-w-md shadow-inner">
                  {auditResults.length === 0 ? (
                    <p className="text-emerald-400 font-bold text-sm flex items-center gap-2"><CheckCircle2 size={18}/> Parabéns! Não há dias em falta neste ano.</p>
                  ) : (
                    <div>
                      <p className="text-orange-400 font-bold text-sm mb-3 flex items-center gap-2"><AlertTriangle size={18}/> Falta preencher os seguintes dias:</p>
                      <ul className="list-disc pl-5 space-y-1 mb-3">
                        {auditResults.map((res, i) => (
                          <li key={i} className="text-slate-300 text-xs font-mono">{res}</li>
                        ))}
                      </ul>
                      <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Copie as datas acima para o injetor de dados ao lado.</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-4 shrink-0 w-full xl:w-auto mt-4 xl:mt-0">
              
              {!showConfirmDelete ? (
                <button onClick={() => setShowConfirmDelete(true)} className="bg-slate-800 hover:bg-red-900/50 text-red-400 hover:text-red-300 px-5 py-3 rounded-xl font-bold flex items-center justify-center gap-2 text-sm w-full transition-colors border border-slate-700 hover:border-red-800 shadow-md"><Trash2 size={18} /> Limpar Histórico Atual</button>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-3 bg-red-950/50 p-4 rounded-xl border border-red-900 shadow-inner">
                  <span className="text-red-400 font-bold text-sm px-2">Tem a certeza absoluta?</span>
                  <div className="flex gap-2 w-full sm:w-auto">
                    <button onClick={() => setShowConfirmDelete(false)} className="flex-1 sm:flex-none bg-slate-800 text-white px-5 py-2.5 rounded-lg text-sm hover:bg-slate-700 transition-colors font-bold border border-slate-700">Cancelar</button>
                    <button onClick={handleClearDatabase} disabled={isDeleting} className="flex-1 sm:flex-none bg-red-600 text-white px-5 py-2.5 rounded-lg text-sm font-bold disabled:opacity-50 hover:bg-red-700 transition-colors shadow-md">Apagar Tudo</button>
                  </div>
                </div>
              )}

              {!showConfirmGen ? (
                <button onClick={() => setShowConfirmGen(true)} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-xl font-bold flex items-center justify-center gap-2 text-sm w-full transition-colors shadow-md shadow-blue-900/20"><Wand2 size={18} /> Gerar Histórico (Escolher Datas)</button>
              ) : (
                <div className="flex flex-col gap-4 bg-slate-950 p-5 rounded-xl border border-blue-900/50 shadow-inner w-full sm:w-auto">
                  <div className="flex flex-col sm:flex-row items-center gap-3 justify-center sm:justify-start">
                    <input type="date" value={genStartDate} onChange={e => setGenStartDate(e.target.value)} className="p-2.5 rounded-lg bg-slate-900 text-white text-sm border border-slate-700 outline-none focus:border-blue-500 w-full sm:w-auto" />
                    <span className="text-slate-500 text-sm font-bold hidden sm:block">até</span>
                    <input type="date" value={genEndDate} onChange={e => setGenEndDate(e.target.value)} className="p-2.5 rounded-lg bg-slate-900 text-white text-sm border border-slate-700 outline-none focus:border-blue-500 w-full sm:w-auto" />
                  </div>
                  <div className="flex gap-2 justify-end w-full">
                    <button onClick={() => setShowConfirmGen(false)} className="flex-1 sm:flex-none bg-slate-800 text-white px-5 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-700 transition-colors border border-slate-700">Cancelar</button>
                    <button onClick={executeDataGeneration} disabled={isGenerating} className="flex-1 sm:flex-none bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-bold hover:bg-blue-700 transition-colors disabled:opacity-50 flex justify-center items-center gap-2 shadow-md">
                      {isGenerating ? <Loader2 size={18} className="animate-spin" /> : <Wand2 size={18} />} Injetar Dados
                    </button>
                  </div>
                  {generationError && <p className="text-red-400 text-xs font-bold text-center mt-1">{generationError}</p>}
                </div>
              )}

            </div>
          </div>
        </div>
      )}
    </div>
  );
}