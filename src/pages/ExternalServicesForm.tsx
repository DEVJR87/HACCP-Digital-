import React, { useState, useEffect, useRef } from 'react';
import { Save, AlertCircle, Clock, CheckCircle2, Bug, Camera, FileText, Loader2, Image as ImageIcon, X, CalendarOff, Edit2, Trash2, FileDown, FileArchive, Link as LinkIcon, ExternalLink, Upload, Building, ShieldCheck } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, doc, updateDoc, deleteDoc } from 'firebase/firestore'; 
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';

interface ServiceRecord {
  id: string;
  date: string;
  validUntil: string | null;
  type: string;
  company: string;
  observations: string;
  image: string | null; 
  fileType?: 'image' | 'pdf' | 'zip' | null;
  externalLink?: string; 
}

const getCurrentDateTimeLocal = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

export default function ExternalServicesForm() {
  const { companyId } = useAuth();

  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [validUntil, setValidUntil] = useState('');
  const [serviceType, setServiceType] = useState('Controlo de Pragas');
  const [company, setCompany] = useState('');
  const [observations, setObservations] = useState('');
  
  const [fileData, setFileData] = useState<string | null>(null);
  const [fileToUpload, setFileToUpload] = useState<File | null>(null);
  const [fileType, setFileType] = useState<'image' | 'pdf' | 'zip' | null>(null);
  const [externalLink, setExternalLink] = useState('');
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // NOVO: MODAL DE APAGAR PREMIUM
  const [logToDelete, setLogToDelete] = useState<ServiceRecord | null>(null);

  const serviceTypes = [
    'Controlo de Pragas',
    'Inspeção de Gás',
    'Limpeza de Exaustores / Chaminés',
    'Manutenção de Extintores',
    'Certificado Ambiental',
    'Auditoria HACCP Externa',
    'Manutenção de Frio',
    'Outros'
  ];

  useEffect(() => {
    if (!companyId) return;

    const q = query(
      collection(db, 'external_services'), 
      where('companyId', '==', companyId)
    );
    
    const unsub = onSnapshot(q, (snapshot) => {
      const recs: ServiceRecord[] = [];
      snapshot.forEach((doc) => recs.push({ id: doc.id, ...doc.data() } as ServiceRecord));
      
      recs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      
      setRecords(recs);
      setIsLoading(false);
    });
    return () => unsub();
  }, [companyId]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');

    if (file.type === 'application/pdf') {
      if (file.size > 800 * 1024) {
        setError('Este PDF é muito grande (máx. 800KB). Use a caixa de "Link da Nuvem" ao lado.');
        return;
      }
      setFileToUpload(file);
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => { setFileData(event.target?.result as string); setFileType('pdf'); };
    } 
    else if (file.type === 'application/zip' || file.type === 'application/x-zip-compressed' || file.name.endsWith('.zip')) {
      if (file.size > 800 * 1024) { 
        setError('Este ficheiro ZIP é muito grande (máx. 800KB). Use a caixa de "Link da Nuvem" ao lado.');
        return;
      }
      setFileToUpload(file);
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => { setFileData(event.target?.result as string); setFileType('zip'); };
    }
    else if (file.type.startsWith('image/')) {
      setFileToUpload(file);
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 800; 
          const scaleSize = MAX_WIDTH / img.width;
          canvas.width = MAX_WIDTH;
          canvas.height = img.height * scaleSize;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
          setFileData(canvas.toDataURL('image/jpeg', 0.6));
          setFileType('image');
        };
      };
    } else {
      setError('Formato não suportado. Use PDF, ZIP ou Fotos.');
    }
  };

  const resetForm = () => {
    setEditingId(null); setDatetime(getCurrentDateTimeLocal()); setValidUntil('');
    setServiceType('Controlo de Pragas'); setCompany(''); setObservations('');
    setFileData(null); setFileToUpload(null); setFileType(null); setExternalLink('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    if (!datetime || !company) { setError('A Data e a Empresa Prestadora são obrigatórias.'); return; }
    setIsSubmitting(true);

    try {
      let finalImageUrl = fileData;

      if (fileToUpload) {
        const fileExtension = fileToUpload.name.split('.').pop();
        const fileName = `external_services/${companyId}/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExtension}`;
        const storageRef = ref(storage, fileName);
        await uploadBytes(storageRef, fileToUpload);
        finalImageUrl = await getDownloadURL(storageRef);
      }

      const payload = {
        companyId: companyId, 
        date: new Date(datetime).toISOString(),
        validUntil: validUntil ? new Date(validUntil).toISOString() : null,
        type: serviceType, company, observations,
        image: finalImageUrl,
        fileType: fileType || (finalImageUrl ? 'image' : null),
        externalLink: externalLink.trim()
      };

      if (editingId) {
        await updateDoc(doc(db, 'external_services', editingId), payload);
        setSuccess('Documento atualizado com sucesso!');
      } else {
        await addDoc(collection(db, 'external_services'), payload);
        setSuccess('Documento guardado com sucesso!');
      }
      resetForm();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) { setError('Erro ao guardar.'); } finally { setIsSubmitting(false); }
  };

  const handleEdit = (rec: ServiceRecord) => {
    setEditingId(rec.id);
    const d = new Date(rec.date);
    const offset = d.getTimezoneOffset() * 60000;
    setDatetime(new Date(d.getTime() - offset).toISOString().slice(0, 16));
    setValidUntil(rec.validUntil ? rec.validUntil.split('T')[0] : '');
    setServiceType(rec.type); setCompany(rec.company); setObservations(rec.observations || '');
    setExternalLink(rec.externalLink || '');
    setFileData(rec.image); setFileType(rec.fileType || (rec.image?.startsWith('data:application/pdf') ? 'pdf' : 'image'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDelete = async () => {
    if (!logToDelete) return;
    try {
      await deleteDoc(doc(db, 'external_services', logToDelete.id));
      setLogToDelete(null);
    } catch (err) {
      console.error('Erro ao apagar', err);
    }
  };

  const downloadFile = (fileUrl: string, companyName: string, type: 'pdf' | 'zip') => {
    if (fileUrl.startsWith('data:')) {
      const link = document.createElement("a");
      link.href = fileUrl;
      link.download = `Doc_${companyName.replace(/\s+/g, '_')}.${type}`;
      link.click();
    } else {
      window.open(fileUrl, '_blank');
    }
  };

  return (
    <div className="max-w-5xl mx-auto pb-12 relative">
      
      {/* MODAL APAGAR PREMIUM */}
      {logToDelete && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-8 text-center border border-slate-100 relative overflow-hidden">
            <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner relative z-10"><Trash2 size={40} /></div>
            <h3 className="text-2xl font-black text-slate-900 mb-3 relative z-10">Apagar Registo?</h3>
            <p className="text-slate-500 mb-8 font-medium relative z-10">Tem a certeza absoluta? O certificado da empresa <strong>{logToDelete.company}</strong> será removido permanentemente.</p>
            <div className="flex gap-3 relative z-10">
              <button onClick={() => setLogToDelete(null)} className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors">Cancelar</button>
              <button onClick={confirmDelete} className="flex-1 py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors shadow-lg shadow-red-600/30">Sim, Apagar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE IMAGEM */}
      {selectedImage && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setSelectedImage(null)}>
          <div className="relative max-w-4xl w-full">
            <button className="absolute -top-12 right-0 text-white hover:text-red-400 p-2 transition-colors"><X size={32} /></button>
            <img src={selectedImage} className="w-full h-auto max-h-[85vh] object-contain rounded-2xl shadow-2xl" />
          </div>
        </div>
      )}

      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3 tracking-tight"><Bug className="text-indigo-500" size={36}/> Serviços Externos</h1>
          <p className="text-slate-500 mt-2 text-lg font-medium">Registe visitas e anexe os certificados ou relatórios técnicos.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 mb-12">
        <div className={`bg-white rounded-[2rem] shadow-lg border border-slate-100 overflow-hidden transition-all duration-300 ${editingId ? 'ring-4 ring-indigo-500/20' : ''}`}>
          
          <div className="p-6 sm:p-8 bg-gradient-to-r from-indigo-600 to-blue-500 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-3">
                <FileText size={24} /> {editingId ? 'Editar Documento' : 'Detalhes da Visita / Serviço'}
              </h2>
              <p className="text-indigo-100 text-sm mt-2 font-medium flex items-center gap-1.5">
                <ShieldCheck size={14}/> Dossier de Pré-Requisitos e Serviços Externos validado pelo Reg. (CE) 852/2004 e Legislação Nacional (SST e SCIE).
              </p>
            </div>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-sm font-bold text-indigo-900 hover:text-red-700 flex items-center gap-1 bg-white/90 hover:bg-white px-3 py-1.5 rounded-lg shadow-sm transition-colors">
                <X size={16} /> Cancelar Edição
              </button>
            )}
          </div>
          
          <div className="p-6 sm:p-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2"><Clock size={16} className="text-slate-400"/> Data Visita *</label>
                <input type="datetime-local" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-700 bg-slate-50 shadow-inner" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2"><CalendarOff size={16} className="text-orange-500" /> Válido Até (Alerta)</label>
                <input type="date" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-700 bg-slate-50 shadow-inner" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Tipo de Serviço *</label>
                <select className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-800 bg-white shadow-sm" value={serviceType} onChange={(e) => setServiceType(e.target.value)}>
                  {serviceTypes.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2"><Building size={16} className="text-slate-400"/> Empresa Prestadora *</label>
                <input type="text" placeholder="Ex: Rentokil, Iberdrola..." className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-800 bg-slate-50" value={company} onChange={(e) => setCompany(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Observações (Opcional)</label>
                <input type="text" placeholder="Notas sobre a intervenção" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium text-slate-800 bg-slate-50" value={observations} onChange={(e) => setObservations(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8 pt-6 border-t border-slate-100">
              <div className="p-5 border-2 border-dashed border-indigo-200 rounded-2xl bg-indigo-50/50 flex flex-col justify-center transition-colors hover:border-indigo-400 group">
                <label className="block text-sm font-bold text-indigo-900 mb-3 flex items-center gap-2">
                  <Upload className="text-indigo-600" /> Anexo Leve (&lt; 800KB)
                </label>
                
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <label className="cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-3 rounded-xl text-sm font-bold transition-all shadow-md hover:shadow-lg flex items-center gap-2 transform group-hover:-translate-y-0.5">
                    <Upload size={18} /> {fileData ? 'Substituir Ficheiro' : 'Escolher ZIP/PDF/Foto'}
                    <input type="file" accept="image/*,application/pdf,.zip,application/zip" capture="environment" className="hidden" onChange={handleFileUpload} ref={fileInputRef} />
                  </label>
                  
                  {fileData && (
                    <div className="flex items-center gap-2 bg-white px-4 py-3 rounded-xl border border-indigo-100 shadow-sm">
                      {fileType === 'image' ? <ImageIcon size={20} className="text-emerald-600"/> : fileType === 'zip' ? <FileArchive size={20} className="text-amber-600"/> : <FileText size={20} className="text-red-600"/>}
                      <span className="text-xs text-emerald-600 font-bold whitespace-nowrap">Anexado!</span>
                      <button type="button" onClick={() => {setFileData(null); setFileToUpload(null); setFileType(null); if(fileInputRef.current) fileInputRef.current.value = '';}} className="p-1.5 bg-red-50 text-red-400 hover:text-red-600 hover:bg-red-100 rounded-lg transition-colors ml-1"><X size={16}/></button>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-5 border-2 border-slate-200 rounded-2xl bg-slate-50 flex flex-col justify-center">
                <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
                  <LinkIcon size={18} className="text-blue-500" /> Link da Nuvem (&gt; 800KB)
                </label>
                <input type="url" placeholder="Ex: Link do Google Drive, OneDrive..." className="w-full p-3.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm shadow-inner" value={externalLink} onChange={(e) => setExternalLink(e.target.value)} />
              </div>
            </div>
          </div>
          
          <div className="p-6 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
            {editingId && <button type="button" onClick={resetForm} className="px-8 py-3.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold transition-colors">Cancelar</button>}
            <button type="submit" disabled={isSubmitting} className="px-10 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl disabled:opacity-50 transition-all shadow-[0_0_20px_rgba(79,70,229,0.4)] transform hover:-translate-y-1 flex items-center gap-2">
              {isSubmitting ? <Loader2 className="animate-spin" /> : <Save size={20} />} {editingId ? 'Atualizar Documento' : 'Guardar Documento'}
            </button>
          </div>
        </div>

        {error && <div className="p-5 bg-red-50 border border-red-100 text-red-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><AlertCircle size={24}/><p>{error}</p></div>}
        {success && <div className="p-5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-2xl text-sm font-bold flex items-center gap-3 shadow-sm"><CheckCircle2 size={24}/><p>{success}</p></div>}
      </form>

      {/* ARQUIVO DIGITAL (HISTÓRICO) */}
      <div>
        <h2 className="text-2xl font-black text-slate-900 mb-6 flex items-center gap-3"><FileText className="text-slate-400" size={28}/> Arquivo Digital</h2>
        {isLoading ? (
          <div className="text-center p-12 text-slate-500 flex justify-center"><Loader2 className="animate-spin" size={40}/></div>
        ) : records.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-[2rem] border border-slate-100 text-slate-500 font-medium">Ainda não tem certificados guardados no sistema.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {records.map(rec => {
              const isExpired = rec.validUntil && new Date(rec.validUntil) < new Date();
              const isZip = rec.fileType === 'zip' || rec.image?.startsWith('data:application/zip');
              const isPdf = rec.fileType === 'pdf' || rec.image?.startsWith('data:application/pdf');

              return (
                <div key={rec.id} className={`bg-white p-6 rounded-2xl border shadow-sm hover:shadow-md transition-all flex flex-col group relative overflow-hidden ${isExpired ? 'border-red-300 ring-1 ring-red-500/10' : 'border-slate-200'}`}>
                  {isExpired && <div className="absolute top-0 right-0 bg-red-500 text-white text-[10px] font-black px-3 py-1 rounded-bl-xl tracking-widest uppercase shadow-sm">Caducado</div>}
                  
                  <div className="flex justify-between items-start mb-3">
                    <span className="bg-indigo-50 text-indigo-700 text-xs font-black px-3 py-1.5 rounded-lg border border-indigo-100">{rec.type}</span>
                    <div className="flex items-center gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => handleEdit(rec)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="Editar"><Edit2 size={16}/></button>
                      <button onClick={() => setLogToDelete(rec)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Apagar"><Trash2 size={16}/></button>
                    </div>
                  </div>
                  
                  <div className="text-[11px] text-slate-400 font-bold mb-3 uppercase tracking-widest">
                    Visita: {new Date(rec.date).toLocaleDateString('pt-PT')}
                  </div>

                  <h3 className="font-black text-slate-800 text-lg mb-1 leading-tight group-hover:text-indigo-700 transition-colors">{rec.company}</h3>
                  
                  {rec.validUntil && (
                    <p className={`text-sm font-bold mb-3 flex items-center gap-1.5 ${isExpired ? 'text-red-600' : 'text-emerald-600'}`}>
                      {isExpired ? <AlertCircle size={16}/> : <CheckCircle2 size={16}/>}
                      {isExpired ? 'Expirou a:' : 'Válido até:'} {new Date(rec.validUntil).toLocaleDateString('pt-PT')}
                    </p>
                  )}
                  {rec.observations && <p className="text-sm text-slate-500 mb-5 font-medium bg-slate-50 p-3 rounded-xl border border-slate-100 italic line-clamp-3">"{rec.observations}"</p>}
                  
                  <div className="mt-auto space-y-2 pt-4 border-t border-slate-100">
                    {rec.image && (
                      <button onClick={() => (isZip || isPdf) ? downloadFile(rec.image!, rec.company, isZip ? 'zip' : 'pdf') : setSelectedImage(rec.image)} 
                        className={`w-full py-3 rounded-xl text-sm font-bold border flex justify-center items-center gap-2 transition-all hover:shadow-sm ${isZip ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200' : isPdf ? 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200' : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'}`}>
                        {isZip ? <FileArchive size={18}/> : isPdf ? <FileDown size={18}/> : <ImageIcon size={18}/>} 
                        {isZip ? 'Descarregar ZIP' : isPdf ? 'Descarregar PDF' : 'Ver Documento (Foto)'}
                      </button>
                    )}
                    {rec.externalLink && (
                      <a href={rec.externalLink} target="_blank" rel="noopener noreferrer" className="w-full py-3 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-sm font-bold border border-blue-200 flex justify-center items-center gap-2 transition-all hover:shadow-sm">
                        <ExternalLink size={18}/> Abrir Link Externo
                      </a>
                    )}
                    {!rec.image && !rec.externalLink && (
                      <div className="w-full text-center py-3 text-sm font-medium text-slate-400 bg-slate-50 rounded-xl border border-slate-100 border-dashed">Sem anexo</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
