import { Thermometer, Droplet, Package, ClipboardCheck, AlertTriangle, Loader2, ShieldAlert, Trash2, Wand2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export default function Dashboard() {
  const [stats, setStats] = useState({
    temperaturas: 0, alertas: 0, oleos: 0, alertasOleos: 0, mercadorias: 0, alertasMercadorias: 0, limpezas: 0
  });

  // --- TRUQUE DO BOTÃO INVISÍVEL ---
  const [devClickCount, setDevClickCount] = useState(0);
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [showConfirmGen, setShowConfirmGen] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [generationError, setGenerationError] = useState('');

  const handleTitleClick = () => {
    setDevClickCount(prev => prev + 1);
    if (devClickCount >= 6) {
      setShowDevPanel(true);
      setDevClickCount(0);
    }
  };
  // ---------------------------------

  useEffect(() => {
    const fetchData = async () => {
      try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const qTemp = query(collection(db, 'temperature_logs'), where('date', '>=', today.toISOString()));
        const snapTemp = await getDocs(qTemp);
        let alertasTemp = 0;
        snapTemp.forEach(doc => { if (doc.data().status === 'critical') alertasTemp++; });

        const qOil = query(collection(db, 'oil_logs'), where('date', '>=', today.toISOString()));
        const snapOil = await getDocs(qOil);
        let alertasOil = 0;
        snapOil.forEach(doc => { if (doc.data().status === 'critical') alertasOil++; });

        const qGoods = query(collection(db, 'goods_logs'), where('date', '>=', today.toISOString()));
        const snapGoods = await getDocs(qGoods);
        let alertasGoods = 0;
        snapGoods.forEach(doc => { if (doc.data().logType === 'critical') alertasGoods++; });

        const qClean = query(collection(db, 'cleaning_logs'), where('date', '>=', today.toISOString()));
        const snapClean = await getDocs(qClean);

        setStats({ 
          temperaturas: snapTemp.size, alertas: alertasTemp,
          oleos: snapOil.size, alertasOleos: alertasOil,
          mercadorias: snapGoods.size, alertasMercadorias: alertasGoods,
          limpezas: snapClean.size
        });
      } catch (error) {
        console.error("Erro:", error);
      }
    };
    fetchData();
  }, []);

  const getRandomTime = (dateStr: string, startH: number, endH: number) => {
    let h = Math.floor(Math.random() * (endH - startH + 1)) + startH;
    let m = Math.floor(Math.random() * 60);
    if (h === 22 && m > 30) m = Math.floor(Math.random() * 31);
    return `${dateStr}T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00.000Z`;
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
      alert("Base de dados limpa com sucesso!");
      window.location.reload();
    } catch (error) {
      alert("Erro ao limpar base de dados.");
    } finally {
      setIsDeleting(false);
    }
  };

  const executeDataGeneration = async () => {
    setIsGenerating(true);
    setGenerationError('');

    try {
      const staffSnap = await getDocs(collection(db, 'staff'));
      const staffList = staffSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (staffList.length === 0) throw new Error("Crie pelo menos um funcionário na aba 'Equipa' primeiro.");

      const eqSnap = await getDocs(collection(db, 'equipments'));
      const equipments = eqSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
      const temps = equipments.filter(e => e.type !== 'fritadeira');
      const fryers = equipments.filter(e => e.type === 'fritadeira');

      const suppliersData: Record<string, {name: string, type: 'frozen' | 'chilled'}> = {
        "Coelho Dias": [{ name: "Batata pre frita congelada", type: "frozen" }, { name: "Pataniscas bacalhau congeladas", type: "frozen" }, { name: "Paloco de bacalhau congelado", type: "frozen" }, { name: "Rissois camarao congelados", type: "frozen" }, { name: "Aros cebola congelados", type: "frozen" }, { name: "Red fish congelado", type: "frozen" }, { name: "Marmota congelada", type: "frozen" }],
        "Recheio": [{ name: "Alheiras", type: "chilled" }, { name: "Salpicao", type: "chilled" }, { name: "Salsicha fresca", type: "chilled" }, { name: "Picanha", type: "chilled" }, { name: "Maminha vitela", type: "chilled" }, { name: "Peitos de frango", type: "chilled" }, { name: "Batata doce pre frita congelada", type: "frozen" }, { name: "Barra queijo", type: "chilled" }, { name: "Barra fiambre", type: "chilled" }],
        "Frigobel": [{ name: "Filete salmao congelado", type: "frozen" }, { name: "Filetes de peixe panado congelado", type: "frozen" }, { name: "Batata Pre frita congelada", type: "frozen" }, { name: "Nuguet panado congelado", type: "frozen" }],
        "Visoalimentar": [{ name: "Rissois Leitao congelado", type: "frozen" }, { name: "Chamuca de frango congelada", type: "frozen" }, { name: "Coxa de frango Congelada", type: "frozen" }]
      } as any;

      const supKeys = Object.keys(suppliersData);
      let current = new Date(new Date().getFullYear(), 0, 1); 
      const end = new Date();
      const promises = [];
      
      // Controladores para a mudança de óleo de cada fritadeira
      const daysSinceLastOilChange: Record<string, number> = {};

      while (current <= end) {
        const dateStr = current.toISOString().split('T')[0];
        const staff = staffList[Math.floor(Math.random() * staffList.length)];
        
        // 1. Temperaturas
        const timeTemp = Math.random() > 0.5 ? getRandomTime(dateStr, 9, 12) : getRandomTime(dateStr, 15, 20);
        temps.forEach(eq => {
           let temp = 0;
           if (eq.type === 'congelacao') temp = +(Math.random() * (-18 - -23) + -23).toFixed(1);
           else if (eq.type === 'quente') temp = +(Math.random() * (85 - 66) + 66).toFixed(1);
           else temp = +(Math.random() * (3.8 - 1.5) + 1.5).toFixed(1); 
           promises.push(addDoc(collection(db, 'temperature_logs'), { equipment: eq.name, equipmentId: eq.id, temperature: temp, correctiveAction: '', date: timeTemp, staffId: staff.id, staffName: staff.name, status: 'ok' }));
        });

        // 2. Óleos (Troca de 4 em 4 dias)
        const timeOil = getRandomTime(dateStr, 14, 16);
        fryers.forEach(fry => {
           if (daysSinceLastOilChange[fry.id] === undefined) {
             daysSinceLastOilChange[fry.id] = Math.floor(Math.random() * 4); // Desfasamento para não mudarem todas no mesmo dia
           }
           daysSinceLastOilChange[fry.id]++;

           let evaluation = 'Bom';
           let action = 'Nenhuma';
           let polar = +(Math.random() * (22 - 12) + 12).toFixed(1);
           let status = 'ok';

           if (daysSinceLastOilChange[fry.id] >= 4) {
               evaluation = 'Substituir';
               polar = +(Math.random() * (28 - 25) + 25).toFixed(1); // Mais de 25% (legalmente exige mudança)
               action = 'Mudança de Óleo';
               status = 'critical'; // Fica guardado na BD mas não afeta os alertas se for resolvido
               daysSinceLastOilChange[fry.id] = 0; // Reinicia o contador para mais 4 dias
           }

           promises.push(addDoc(collection(db, 'oil_logs'), { equipment: fry.name, equipmentId: fry.id, evaluation, polarCompounds: polar, action, date: timeOil, staffId: staff.id, staffName: staff.name, status: status }));
        });

        // 3. Mercadorias
        const dayOfWeek = current.getDay();
        if (dayOfWeek === 1 || dayOfWeek === 3 || dayOfWeek === 5) {
           const timeGoods = getRandomTime(dateStr, 9, 11);
           const randomSup = supKeys[Math.floor(Math.random() * supKeys.length)];
           const productsList = suppliersData[randomSup] as any;
           
           for(let i=0; i<2; i++) {
              const randomProd = productsList[Math.floor(Math.random() * productsList.length)];
              let receiveTemp = randomProd.type === 'frozen' ? +(Math.random() * (-18 - -22) + -22).toFixed(1) : +(Math.random() * (4.0 - 1.0) + 1.0).toFixed(1);
              promises.push(addDoc(collection(db, 'goods_logs'), { date: timeGoods, supplier: randomSup, product: randomProd.name, batch: `L-${Math.floor(Math.random() * 9000) + 1000}`, temperature: receiveTemp, status: 'Aceite', correctiveAction: '', staffId: staff.id, staffName: staff.name, logType: 'ok' }));
           }
        }

        // 4. Limpezas
        const areas = [
           { name: 'WC Homens', tasks: ['Limpeza da Noite', 'Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'] },
           { name: 'WC Senhoras', tasks: ['Limpeza da Noite', 'Reposição de Papel/Sabonete', 'Higienização de Sanitários e Pisos'] },
           { name: 'Cozinha', tasks: ['Pavimentos (Diário)', 'Mesas de Trabalho (Diário)', 'Utensílios de Limpeza (Diário)'] },
           { name: 'Sala de Refeições', tasks: ['Pavimentos', 'Mesas e Cadeiras'] }
        ];

        areas.forEach(area => {
           const timeClean = getRandomTime(dateStr, 18, 22);
           promises.push(addDoc(collection(db, 'cleaning_logs'), { date: timeClean, area: area.name, tasks: area.tasks, staffId: staff.id, staffName: staff.name }));
        });

        if (promises.length > 200) {
          await Promise.all(promises);
          promises.length = 0;
        }
        current.setDate(current.getDate() + 1);
      }

      if (promises.length > 0) await Promise.all(promises);

      setShowConfirmGen(false);
      setShowDevPanel(false);
      alert("Histórico gerado! Óleos substituídos automaticamente a cada 4 dias.");
      window.location.reload(); 
      
    } catch(err: any) {
      console.error(err);
      setGenerationError(err.message || "Erro ao gerar histórico. Tente novamente.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div>
          <h1 
            className="text-2xl font-bold text-slate-900 cursor-pointer select-none" 
            onClick={handleTitleClick}
            title="Clique várias vezes para menu secreto"
          >
            Visão Geral
          </h1>
          <p className="text-slate-500">Resumo do estado HACCP do seu estabelecimento.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="bg-blue-500 p-3 rounded-lg text-white">
            <Thermometer size={24} />
          </div>
          <div>
            <p className="text-sm text-slate-500 font-medium">Temperaturas Hoje</p>
            <p className="text-2xl font-bold text-slate-900">{stats.temperaturas}</p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="bg-amber-500 p-3 rounded-lg text-white">
            <Droplet size={24} />
          </div>
          <div>
            <p className="text-sm text-slate-500 font-medium">Óleos Hoje</p>
            <p className="text-2xl font-bold text-slate-900">{stats.oleos}</p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="bg-emerald-500 p-3 rounded-lg text-white">
            <Package size={24} />
          </div>
          <div>
            <p className="text-sm text-slate-500 font-medium">Entregas Hoje</p>
            <p className="text-2xl font-bold text-slate-900">{stats.mercadorias}</p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="bg-purple-500 p-3 rounded-lg text-white">
            <ClipboardCheck size={24} />
          </div>
          <div>
            <p className="text-sm text-slate-500 font-medium">Limpezas Hoje</p>
            <p className="text-2xl font-bold text-slate-900">{stats.limpezas}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Ações Rápidas</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Link to="/temperaturas" className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-lg hover:bg-blue-50 transition-colors border border-slate-100 group shadow-sm">
              <Thermometer className="text-slate-400 group-hover:text-blue-500 mb-2" size={32} />
              <span className="text-sm font-medium text-slate-700 text-center">Registar Temp.</span>
            </Link>
            <Link to="/oleos" className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-lg hover:bg-amber-50 transition-colors border border-slate-100 group shadow-sm">
              <Droplet className="text-slate-400 group-hover:text-amber-500 mb-2" size={32} />
              <span className="text-sm font-medium text-slate-700 text-center">Avaliar Óleo</span>
            </Link>
            <Link to="/mercadorias" className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-lg hover:bg-emerald-50 transition-colors border border-slate-100 group shadow-sm">
              <Package className="text-slate-400 group-hover:text-emerald-500 mb-2" size={32} />
              <span className="text-sm font-medium text-slate-700 text-center">Receção Merc.</span>
            </Link>
            <Link to="/limpezas" className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-lg hover:bg-purple-50 transition-colors border border-slate-100 group shadow-sm">
              <ClipboardCheck className="text-slate-400 group-hover:text-purple-500 mb-2" size={32} />
              <span className="text-sm font-medium text-slate-700 text-center">Plano Limpeza</span>
            </Link>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <AlertTriangle className="text-red-500" size={20} />
            Avisos Críticos
          </h2>
          <div className="space-y-4">
            {stats.alertas > 0 && <div className="flex gap-3 items-start border-b border-slate-50 pb-3"><div className="w-2 h-2 mt-2 rounded-full bg-red-500 shrink-0" /><div><p className="text-sm font-bold text-red-700">Temperaturas</p><p className="text-sm text-slate-600">Teve {stats.alertas} registo(s) crítico(s) hoje.</p></div></div>}
            {stats.alertasOleos > 0 && <div className="flex gap-3 items-start border-b border-slate-50 pb-3"><div className="w-2 h-2 mt-2 rounded-full bg-amber-500 shrink-0" /><div><p className="text-sm font-bold text-amber-700">Óleo Degradado</p><p className="text-sm text-slate-600">Teve {stats.alertasOleos} avaliação(ões) crítica(s) de óleo hoje. Mude o óleo.</p></div></div>}
            {stats.alertasMercadorias > 0 && <div className="flex gap-3 items-start border-b border-slate-50 pb-3"><div className="w-2 h-2 mt-2 rounded-full bg-red-500 shrink-0" /><div><p className="text-sm font-bold text-red-700">Mercadoria Rejeitada</p><p className="text-sm text-slate-600">Rejeitou {stats.alertasMercadorias} produto(s) hoje.</p></div></div>}
            {stats.alertas === 0 && stats.alertasOleos === 0 && stats.alertasMercadorias === 0 && <p className="text-sm text-slate-500">Tudo conforme as normas da ASAE.</p>}
          </div>
        </div>
      </div>

      {/* PAINEL DE DESENVOLVEDOR ESCONDIDO (Aparece ao clicar 7x no título) */}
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
                <button onClick={() => setShowConfirmDelete(true)} className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-red-400 px-4 py-2 rounded-lg font-bold transition-colors flex items-center gap-2 text-sm justify-center">
                  <Trash2 size={16} /> Limpar Histórico Atual
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-red-900/30 p-2 rounded-lg border border-red-900">
                  <span className="text-red-400 font-medium text-xs px-2">Tem a certeza?</span>
                  <button onClick={() => setShowConfirmDelete(false)} className="bg-slate-700 hover:bg-slate-600 text-white px-3 py-1 rounded-md text-xs font-medium">Cancelar</button>
                  <button onClick={handleClearDatabase} disabled={isDeleting} className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded-md text-xs font-bold disabled:opacity-50">{isDeleting ? 'A apagar...' : 'Apagar Tudo'}</button>
                </div>
              )}

              {!showConfirmGen ? (
                <button onClick={() => setShowConfirmGen(true)} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-bold transition-colors flex items-center gap-2 text-sm justify-center">
                  <Wand2 size={16} /> Gerar Histórico de 2026
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-slate-800 p-2 rounded-lg border border-blue-900">
                  <button onClick={() => setShowConfirmGen(false)} className="bg-slate-700 hover:bg-slate-600 text-white px-3 py-1 rounded-md text-xs font-medium">Cancelar</button>
                  <button onClick={executeDataGeneration} disabled={isGenerating} className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-md text-xs font-bold disabled:opacity-50 flex items-center gap-2">{isGenerating ? <Loader2 size={14} className="animate-spin" /> : null} Injetar Dados</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}