import React, { useState } from 'react';
import { ShieldAlert, Lock, Unlock, FileText, Search, Loader2, CalendarDays, UserCircle, AlertTriangle, ShieldCheck } from 'lucide-react';
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { db, auth } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { generateAuditReportPDF } from '../lib/pdfGenerator';

interface AuditLog {
  id: string;
  action: 'EDITOU' | 'APAGOU';
  module: string;
  userEmail: string;
  details: string;
  timestamp: string;
  oldData?: any;
  newData?: any;
}

export default function AuditLogs() {
  const { companyId, currentUser } = useAuth();
  
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [password, setPassword] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState('');
  
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    
    setIsAuthenticating(true);
    setAuthError('');
    
    try {
      if (!currentUser?.email) throw new Error("Utilizador não encontrado.");
      
      const credential = EmailAuthProvider.credential(currentUser.email, password);
      // Aqui está a correção: usar auth.currentUser! para o Firebase aceitar a validação
      await reauthenticateWithCredential(auth.currentUser!, credential);
      
      setIsUnlocked(true);
      fetchLogs();
    } catch (err: any) {
      console.error(err);
      setAuthError('Palavra-passe incorreta. Acesso negado.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const fetchLogs = async () => {
    if (!companyId) return;
    setIsLoadingLogs(true);
    
    try {
      let q;
      if (companyId === 'master_junior') {
        // Admin vê tudo
        q = query(collection(db, 'audit_logs'), orderBy('timestamp', 'desc'), limit(100));
      } else {
        // Cliente vê apenas os seus
        q = query(collection(db, 'audit_logs'), where('companyId', '==', companyId), orderBy('timestamp', 'desc'), limit(100));
      }
      
      const snap = await getDocs(q);
      const fetchedLogs: AuditLog[] = [];
      snap.forEach(doc => {
        fetchedLogs.push({ id: doc.id, ...doc.data() } as AuditLog);
      });
      
      setLogs(fetchedLogs);
    } catch (err) {
      console.error("Erro ao carregar auditoria:", err);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  if (!isUnlocked) {
    return (
      <div className="max-w-2xl mx-auto pt-12 pb-24 px-4">
        <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden">
          <div className="bg-slate-900 p-8 text-center relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-500 via-orange-500 to-red-500"></div>
            <ShieldAlert className="mx-auto text-red-500 mb-4" size={48} />
            <h1 className="text-2xl font-black text-white mb-2">Cofre de Auditoria (ASAE)</h1>
            <p className="text-slate-400 font-medium">Área restrita de alta segurança. Acesso exclusivo à gerência.</p>
          </div>
          
          <div className="p-8">
            <div className="bg-red-50 border border-red-100 rounded-2xl p-4 flex items-start gap-3 mb-4">
              <AlertTriangle className="text-red-500 shrink-0 mt-0.5" size={20} />
              <p className="text-sm text-red-800 font-medium leading-relaxed">
                Esta área contém o histórico inalterável de todas as edições e eliminações de registos efetuadas na aplicação. 
                Para garantir a integridade dos dados perante as autoridades, confirme a sua identidade.
              </p>
            </div>

            {/* ESCUDO LEGAL NA PORTA DO COFRE - AQUI FORA PARA TODOS VEREM */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-4 mb-8 shadow-lg transform hover:scale-[1.02] transition-transform">
              <ShieldCheck className="text-emerald-400 shrink-0" size={32} />
              <p className="text-[11px] sm:text-xs font-black uppercase tracking-widest leading-tight text-slate-300">
                Rastreabilidade Documental em estrito cumprimento do <br/>
                <span className="text-emerald-400 text-sm">Art. 5º do Reg. (CE) 852/2004 e Reg. (CE) 178/2002.</span>
              </p>
            </div>

            <form onSubmit={handleUnlock} className="space-y-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Palavra-passe da sua Conta</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Lock className="text-slate-400" size={20} />
                  </div>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 transition-all font-medium"
                    placeholder="Introduza a sua password..."
                    required
                  />
                </div>
                {authError && <p className="text-sm text-red-600 font-bold mt-2">{authError}</p>}
              </div>

              <button
                type="submit"
                disabled={isAuthenticating || !password}
                className="w-full py-4 bg-slate-900 hover:bg-black text-white rounded-xl font-bold transition-all shadow-lg shadow-slate-900/20 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isAuthenticating ? <Loader2 className="animate-spin" size={20} /> : <Unlock size={20} />}
                Desbloquear Cofre
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const filteredLogs = logs.filter(log => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      (log.module?.toLowerCase() || '').includes(term) ||
      (log.action?.toLowerCase() || '').includes(term) ||
      (log.userEmail?.toLowerCase() || '').includes(term) ||
      (log.details?.toLowerCase() || '').includes(term)
    );
  });

  const handleExportAuditPDF = async () => {
    if (filteredLogs.length === 0) return;
    setIsExporting(true);
    try {
      await generateAuditReportPDF(filteredLogs, companyId);
    } catch (e) {
      console.error("Erro ao exportar PDF de auditoria:", e);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3 tracking-tight">
            <ShieldAlert className="text-red-600" size={36}/> 
            Auditoria ASAE
          </h1>
          <p className="text-slate-500 mt-2 text-lg font-medium">Registo inalterável de edições e eliminações.</p>
        </div>
        <button 
          onClick={handleExportAuditPDF}
          disabled={isExporting || filteredLogs.length === 0}
          className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-red-600/20 flex items-center gap-2 disabled:opacity-50"
        >
          {isExporting ? <Loader2 size={20} className="animate-spin" /> : <FileText size={20} />}
          Exportar PDF (ASAE)
        </button>
      </div>

      <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden">
        <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row gap-4 justify-between items-center">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
            <input 
              type="text" 
              placeholder="Pesquisar por módulo, funcionário ou motivo..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 transition-all text-sm font-medium outline-none"
            />
          </div>
          <div className="flex items-center gap-2 text-sm font-bold text-slate-500">
            <Lock size={16} className="text-emerald-500" /> Cofre Desbloqueado ({filteredLogs.length})
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="p-5 text-sm font-bold text-slate-600 uppercase tracking-wider">Data & Hora</th>
                <th className="p-5 text-sm font-bold text-slate-600 uppercase tracking-wider">Módulo</th>
                <th className="p-5 text-sm font-bold text-slate-600 uppercase tracking-wider">Ação</th>
                <th className="p-5 text-sm font-bold text-slate-600 uppercase tracking-wider">Utilizador</th>
                <th className="p-5 text-sm font-bold text-slate-600 uppercase tracking-wider">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoadingLogs ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    <Loader2 className="animate-spin mx-auto" size={24} />
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center">
                    <ShieldAlert className="mx-auto text-slate-300 mb-4" size={48} />
                    <p className="text-slate-500 font-medium text-lg">Nenhum registo de auditoria encontrado.</p>
                    <p className="text-slate-400 text-sm mt-1">O sistema está seguro e sem alterações suspeitas.</p>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="p-5">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                        <CalendarDays size={16} className="text-slate-400" />
                        {new Date(log.timestamp).toLocaleString('pt-PT')}
                      </div>
                    </td>
                    <td className="p-5">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700">
                        {log.module}
                      </span>
                    </td>
                    <td className="p-5">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-black ${
                        log.action === 'APAGOU' ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'
                      }`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="p-5">
                      <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
                        <UserCircle size={16} className="text-slate-400" />
                        {log.userEmail}
                      </div>
                    </td>
                    <td className="p-5">
                      <p className="text-sm font-medium text-slate-800">{log.details}</p>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}