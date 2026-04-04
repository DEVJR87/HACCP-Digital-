import { useState, useEffect } from 'react';
import { Save, AlertCircle, Clock, UserCircle, KeyRound, CheckCircle2, Truck, PackageCheck, AlertTriangle, FileDown, Loader2, CalendarDays } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { generateHACCPReportGoods } from '../lib/pdfGenerator';
import { startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '../contexts/AuthContext'; // <-- 1. IMPORTAMOS O CÉREBRO AQUI

interface Staff {
  id: string;
  name: string;
  pin: string;
}

const getCurrentDateTimeLocal = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

export default function GoodsForm() {
  const { companyId } = useAuth(); // <-- 2. PUXAMOS O CARIMBO DE SEGURANÇA DA EMPRESA

  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [uniqueSuppliers, setUniqueSuppliers] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Estados do Formulário
  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [supplier, setSupplier] = useState('');
  const [product, setProduct] = useState('');
  const [batch, setBatch] = useState('');
  const [temperature, setTemperature] = useState('');
  const [status, setStatus] = useState<'Aceite' | 'Rejeitado'>('Aceite');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Estados para Exportação de PDF
  const [exportMonth, setExportMonth] = useState(new Date().toISOString().slice(0, 7)); 
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    if (!companyId) return; // Se não tem carimbo, aguarda.

    // 3. FILTRO: Traz SÓ os funcionários da sua empresa!
    const qStaff = query(collection(db, 'staff'), where('companyId', '==', companyId));
    const unsubStaff = onSnapshot(qStaff, (snapshot) => {
      const sList: Staff[] = [];
      snapshot.forEach((doc) => sList.push({ id: doc.id, ...doc.data() } as Staff));
      setStaffList(sList);
    });

    // 4. FILTRO: Traz SÓ os fornecedores usados por si no passado
    const qGoods = query(collection(db, 'goods_logs'), where('companyId', '==', companyId));
    const unsubGoods = onSnapshot(qGoods, (snapshot) => {
      const suppliers = new Set<string>();
      snapshot.forEach((doc) => {
        const sup = doc.data().supplier;
        if (sup) suppliers.add(sup);
      });
      setUniqueSuppliers(Array.from(suppliers).sort());
      setIsLoading(false);
    });

    return () => { unsubStaff(); unsubGoods(); };
  }, [companyId]); // Atualiza se a conta mudar

  const handleExportPDF = async () => {
    setIsExporting(true);
    setExportError('');
    try {
      const targetDate = new Date(exportMonth + '-01T00:00:00');
      const start = startOfMonth(targetDate).toISOString();
      const end = endOfMonth(targetDate).toISOString();

      // TRUQUE ANTI-ERRO: Filtramos por empresa na Base de Dados e por Data na nossa Aplicação
      const q = query(collection(db, 'goods_logs'), where('companyId', '==', companyId));
      const querySnapshot = await getDocs(q);
      
      const logs: any[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        // Filtro de data feito de forma inteligente para evitar erros de INDEX no Firebase
        if (data.date >= start && data.date <= end) {
          logs.push({ id: doc.id, ...data });
        }
      });
      
      logs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      if (logs.length === 0) {
        setExportError('Não existem receções registadas no mês selecionado.');
        setIsExporting(false);
        return;
      }

      await generateHACCPReportGoods(targetDate, logs);
    } catch (err) {
      setExportError('Erro ao gerar o PDF. Tente novamente.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    if (!datetime || !supplier || !product || !staffId || !pin) {
      setError('Preencha todos os campos obrigatórios (marcados com *).');
      return;
    }

    if (status === 'Rejeitado' && !correctiveAction) {
      setError('Se rejeitou a mercadoria, é obrigatório indicar a Ação Corretiva.');
      return;
    }

    const selectedStaff = staffList.find(s => s.id === staffId);
    if (!selectedStaff || selectedStaff.pin !== pin) {
      setError('PIN incorreto para o funcionário selecionado.');
      return;
    }

    setIsSubmitting(true);

    try {
      // 5. CARIMBO: O novo registo de mercadoria recebe o selo da sua empresa
      await addDoc(collection(db, 'goods_logs'), {
        companyId: companyId, 
        date: new Date(datetime).toISOString(),
        supplier,
        product,
        batch: batch || 'N/A',
        temperature: temperature ? parseFloat(temperature) : null,
        status,
        correctiveAction: status === 'Rejeitado' ? correctiveAction : '',
        staffId: selectedStaff.id,
        staffName: selectedStaff.name,
        logType: status === 'Rejeitado' ? 'critical' : 'ok'
      });

      setSuccess(`"${product}" registado com sucesso!`);
      
      setProduct('');
      setBatch('');
      setTemperature('');
      setStatus('Aceite');
      setCorrectiveAction('');
      
      setTimeout(() => setSuccess(''), 3000);

    } catch (err) {
      setError('Erro ao guardar o registo. Verifique a sua internet.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <div className="p-8 text-center text-slate-500">A preparar formulário...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-6 flex flex-col md:flex-row justify-between md:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Receção de Mercadorias</h1>
          <p className="text-slate-500">Registe a entrada de produtos e imprima as guias.</p>
        </div>
        
        <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex items-center gap-3">
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-emerald-100">
            <CalendarDays size={18} className="text-emerald-600" />
            <input 
              type="month" 
              value={exportMonth}
              onChange={(e) => setExportMonth(e.target.value)}
              className="outline-none text-sm text-slate-700 bg-transparent font-medium"
            />
          </div>
          <button 
            onClick={handleExportPDF}
            disabled={isExporting}
            className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 text-sm font-bold shadow-sm"
          >
            {isExporting ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />}
            Gerar PDF
          </button>
        </div>
      </div>
      
      {exportError && (
        <div className="mb-6 p-3 bg-red-50 text-red-600 text-sm rounded-lg flex items-center gap-2 border border-red-200">
          <AlertCircle size={16} /> {exportError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b pb-2">
            <Truck className="text-emerald-500" /> Dados da Guia/Fornecedor
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-2">
                <Clock size={16} className="text-slate-400" /> Data e Hora *
              </label>
              <input
                type="datetime-local"
                className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                value={datetime}
                onChange={(e) => setDatetime(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Fornecedor *</label>
              <input
                type="text"
                list="suppliers-list"
                placeholder="Ex: Makro, Recheio..."
                className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                autoComplete="off"
              />
              <datalist id="suppliers-list">
                {uniqueSuppliers.map(sup => (
                  <option key={sup} value={sup} />
                ))}
              </datalist>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b pb-2">
            <PackageCheck className="text-emerald-500" /> Detalhes do Produto
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Produto *</label>
              <input
                type="text"
                placeholder="Ex: Carne Picada de Bovino"
                className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                value={product}
                onChange={(e) => setProduct(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Lote ou Validade</label>
              <input
                type="text"
                placeholder="Ex: L-12345 / 12-10-2026"
                className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Temp. na Receção (ºC) <span className="text-slate-400 font-normal">(Só Frio)</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.1"
                  placeholder="Ex: 3.5"
                  className="w-full p-3 pr-8 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                  value={temperature}
                  onChange={(e) => setTemperature(e.target.value)}
                />
                <span className="absolute right-3 top-3 text-slate-400 font-medium">ºC</span>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Estado da Embalagem *</label>
              <select
                className={`w-full p-3 border rounded-lg outline-none font-medium ${status === 'Rejeitado' ? 'bg-red-50 border-red-300 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Aceite' | 'Rejeitado')}
              >
                <option value="Aceite">✓ Conforme (Aceite)</option>
                <option value="Rejeitado">✕ Danificada/Fora Validade</option>
              </select>
            </div>
          </div>

          {status === 'Rejeitado' && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <label className="block text-sm font-bold text-red-800 mb-2 flex items-center gap-1">
                <AlertTriangle size={16} /> Ação Corretiva Obrigatória
              </label>
              <input
                type="text"
                placeholder="Ex: Embalagem rasgada. Devolvido ao fornecedor."
                className="w-full p-3 border border-red-300 rounded-lg focus:ring-2 focus:ring-red-500 outline-none bg-white"
                value={correctiveAction}
                onChange={(e) => setCorrectiveAction(e.target.value)}
              />
            </div>
          )}
        </div>

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-start gap-3 text-sm">
            <AlertCircle size={20} className="shrink-0 mt-0.5" />
            <p className="font-bold">{error}</p>
          </div>
        )}
        {success && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-start gap-3 text-sm">
            <CheckCircle2 size={20} className="shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Sucesso!</p>
              <p>{success}</p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <UserCircle className="text-emerald-600" /> Assinatura de quem recebeu
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Funcionário *</label>
              <select
                className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
              >
                <option value="">Selecione o seu nome...</option>
                {staffList.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1">
                <KeyRound size={14} /> PIN *
              </label>
              <input
                type="password"
                maxLength={4}
                className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none font-mono tracking-widest"
                placeholder="••••"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
              />
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end gap-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-8 py-3 w-full sm:w-auto bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />}
              {isSubmitting ? 'A Guardar...' : 'Guardar e Adicionar Outro'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}