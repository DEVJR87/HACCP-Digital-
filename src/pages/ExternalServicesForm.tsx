import { useState, useEffect, useRef } from 'react';
import { Save, AlertCircle, Clock, CheckCircle2, Bug, Camera, FileText, Loader2, Image as ImageIcon, X, CalendarOff, Edit2, Trash2, FileDown, FileArchive, Link as LinkIcon, ExternalLink, Upload } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, doc, updateDoc, deleteDoc } from 'firebase/firestore'; // <-- Removemos o orderBy daqui
import { db } from '../lib/firebase';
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
  const [fileType, setFileType] = useState<'image' | 'pdf' | 'zip' | null>(null);
  const [externalLink, setExternalLink] = useState('');
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

    // PEDIMOS AO FIREBASE APENAS PARA FILTRAR A EMPRESA
    const q = query(
      collection(db, 'external_services'), 
      where('companyId', '==', companyId)
    );
    
    const unsub = onSnapshot(q, (snapshot) => {
      const recs: ServiceRecord[] = [];
      snapshot.forEach((doc) => recs.push({ id: doc.id, ...doc.data() } as ServiceRecord));
      
      // E AQUI, A NOSSA APP FAZ A ORDENAÇÃO POR DATAS (Mais rápido e sem erros!)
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
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => { setFileData(event.target?.result as string); setFileType('pdf'); };
    } 
    else if (file.type === 'application/zip' || file.type === 'application/x-zip-compressed' || file.name.endsWith('.zip')) {
      if (file.size > 800 * 1024) { 
        setError('Este ficheiro ZIP é muito grande (máx. 800KB). Use a caixa de "Link da Nuvem" ao lado.');
        return;
      }
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => { setFileData(event.target?.result as string); setFileType('zip'); };
    }
    else if (file.type.startsWith('image/')) {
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
    setFileData(null); setFileType(null); setExternalLink('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    if (!datetime || !company) { setError('A Data e a Empresa Prestadora são obrigatórias.'); return; }
    setIsSubmitting(true);

    try {
      const payload = {
        companyId: companyId, // <-- CARIMBO MANTIDO
        date: new Date(datetime).toISOString(),
        validUntil: validUntil ? new Date(validUntil).toISOString() : null,
        type: serviceType, company, observations,
        image: fileData,
        fileType: fileType || (fileData ? 'image' : null),
        externalLink: externalLink.trim()
      };

      if (editingId) {
        await updateDoc(doc(db, 'external_services', editingId), payload);
        setSuccess('Documento atualizado!');
      } else {
        await addDoc(collection(db, 'external_services'), payload);
        setSuccess('Documento guardado!');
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

  const handleDelete = async (id: string) => {
    if (window.confirm('Tem a certeza que deseja apagar este certificado? Esta ação é irreversível.')) {
      try {
        await deleteDoc(doc(db, 'external_services', id));
      } catch (err) {
        console.error('Erro ao apagar', err);
      }
    }
  };

  const downloadFile = (base64Data: string, companyName: string, type: 'pdf' | 'zip') => {
    const link = document.createElement("a");
    link.href = base64Data;
    link.download = `Doc_${companyName.replace(/\s+/g, '_')}.${type}`;
    link.click();
  };

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Serviços Externos e Certificados</h1>
        <p className="text-slate-500">Registe visitas e anexe ficheiros ZIP, PDF ou Links do Drive.</p>
      </div>

      {selectedImage && (
        <div className="fixed inset-0 bg-slate-900/90 flex items-center justify-center z-50 p-4" onClick={() => setSelectedImage(null)}>
          <div className="relative max-w-3xl w-full">
            <button className="absolute -top-10 right-0 text-white"><X size={32} /></button>
            <img src={selectedImage} className="w-full h-auto rounded-lg shadow-2xl" />
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 mb-10">
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b pb-2">
            <FileText className="text-indigo-500" /> {editingId ? 'Editar Documento' : 'Detalhes do Serviço'}
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Data Visita *</label>
            <input type="datetime-local" className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={datetime} onChange={(e) => setDatetime(e.target.value)} /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-2"><CalendarOff size={16} className="text-orange-400" /> Válido Até (Alerta)</label>
            <input type="date" className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Serviço *</label>
            <select className="w-full p-3 border rounded-lg bg-slate-50 font-bold focus:ring-2 focus:ring-indigo-500 outline-none" value={serviceType} onChange={(e) => setServiceType(e.target.value)}>
              {serviceTypes.map(t => <option key={t} value={t}>{t}</option>)}
            </select></div>
          </div>

          <div className="mb-4"><label className="block text-sm font-medium text-slate-700 mb-1">Empresa Prestadora *</label>
          <input type="text" className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={company} onChange={(e) => setCompany(e.target.value)} /></div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-700 mb-1">Observações (Opcional)</label>
            <input type="text" className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={observations} onChange={(e) => setObservations(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
            <div className="p-4 border-2 border-dashed border-indigo-200 rounded-xl bg-indigo-50/50 flex flex-col justify-center">
              <label className="block text-sm font-bold text-indigo-900 mb-3 flex items-center gap-2">
                <Upload className="text-indigo-600" /> Anexo Leve (&lt; 800KB)
              </label>
              
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <label className="cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold transition-colors shadow-sm flex items-center gap-2">
                  <Upload size={18} /> {fileData ? 'Substituir' : 'Escolher ZIP/PDF/Foto'}
                  <input type="file" accept="image/*,application/pdf,.zip,application/zip" capture="environment" className="hidden" onChange={handleFileUpload} ref={fileInputRef} />
                </label>
                
                {fileData && (
                  <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-indigo-100 shadow-sm">
                    {fileType === 'image' ? <ImageIcon size={20} className="text-emerald-600"/> : fileType === 'zip' ? <FileArchive size={20} className="text-amber-600"/> : <FileText size={20} className="text-red-600"/>}
                    <span className="text-xs text-emerald-600 font-bold whitespace-nowrap">Anexado!</span>
                    <button type="button" onClick={() => {setFileData(null); setFileType(null); if(fileInputRef.current) fileInputRef.current.value = '';}} className="p-1 text-slate-400 hover:text-red-500"><X size={16}/></button>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-2 border-slate-200 rounded-xl bg-slate-50 flex flex-col justify-center">
              <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
                <LinkIcon size={18} className="text-blue-500" /> Link da Nuvem (&gt; 800KB)
              </label>
              <input type="url" placeholder="Ex: Link do Google Drive" className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" value={externalLink} onChange={(e) => setExternalLink(e.target.value)} />
            </div>
          </div>
        </div>

        {error && <div className="p-4 bg-red-50 text-red-700 rounded-lg text-sm font-bold flex items-center gap-2"><AlertCircle size={20}/>{error}</div>}
        {success && <div className="p-4 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-bold flex items-center gap-2"><CheckCircle2 size={20}/>{success}</div>}

        <div className="flex justify-end gap-3">
          {editingId && <button type="button" onClick={resetForm} className="px-6 py-3 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg font-bold transition-colors">Cancelar</button>}
          <button type="submit" disabled={isSubmitting} className="px-8 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg disabled:opacity-50 transition-colors flex items-center gap-2">
            {isSubmitting ? <Loader2 className="animate-spin" /> : <Save size={20} />} {editingId ? 'Atualizar' : 'Guardar'}
          </button>
        </div>
      </form>

      <div>
        <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><Bug className="text-slate-700"/> Arquivo Digital</h2>
        {isLoading ? (
          <div className="text-center p-8 text-slate-500 flex justify-center"><Loader2 className="animate-spin" /></div>
        ) : records.length === 0 ? (
          <div className="bg-white p-8 text-center rounded-xl border border-slate-100 text-slate-500">Ainda não tem certificados guardados.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {records.map(rec => {
              const isExpired = rec.validUntil && new Date(rec.validUntil) < new Date();
              const isZip = rec.fileType === 'zip' || rec.image?.startsWith('data:application/zip');
              const isPdf = rec.fileType === 'pdf' || rec.image?.startsWith('data:application/pdf');

              return (
                <div key={rec.id} className={`bg-white p-5 rounded-xl border shadow-sm flex flex-col ${isExpired ? 'border-red-300 bg-red-50' : 'border-slate-200'}`}>
                  
                  <div className="flex justify-between items-start mb-2">
                    <span className="bg-indigo-100 text-indigo-800 text-xs font-bold px-2.5 py-1 rounded-full">{rec.type}</span>
                    <div className="flex items-center gap-2">
                      <button onClick={() => handleEdit(rec)} className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors" title="Editar"><Edit2 size={16}/></button>
                      <button onClick={() => handleDelete(rec.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors" title="Apagar"><Trash2 size={16}/></button>
                    </div>
                  </div>
                  
                  <div className="text-xs text-slate-500 font-medium mb-3 border-b pb-2">
                    Registado a: {new Date(rec.date).toLocaleDateString('pt-PT')}
                  </div>

                  <h3 className="font-bold text-slate-800 mb-1">{rec.company}</h3>
                  
                  {rec.validUntil && (
                    <p className={`text-sm font-bold mb-2 ${isExpired ? 'text-red-600' : 'text-emerald-600'}`}>
                      {isExpired ? '⚠️ Expirado desde:' : '✓ Válido até:'} {new Date(rec.validUntil).toLocaleDateString('pt-PT')}
                    </p>
                  )}
                  {rec.observations && <p className="text-sm text-slate-600 mb-4 line-clamp-2">Obs: {rec.observations}</p>}
                  
                  <div className="mt-auto space-y-2 pt-2">
                    {rec.image && (
                      <button onClick={() => (isZip || isPdf) ? downloadFile(rec.image!, rec.company, isZip ? 'zip' : 'pdf') : setSelectedImage(rec.image)} 
                        className={`w-full py-2.5 rounded-lg text-sm font-bold border flex justify-center items-center gap-2 transition-colors ${isZip ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200' : isPdf ? 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200' : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'}`}>
                        {isZip ? <FileArchive size={16}/> : isPdf ? <FileDown size={16}/> : <ImageIcon size={16}/>} 
                        {isZip ? 'Descarregar ZIP' : isPdf ? 'Descarregar PDF' : 'Ver Fotografia'}
                      </button>
                    )}
                    {rec.externalLink && (
                      <a href={rec.externalLink} target="_blank" rel="noopener noreferrer" className="w-full py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-sm font-bold border border-blue-200 flex justify-center items-center gap-2 transition-colors">
                        <ExternalLink size={16}/> Abrir Link da Nuvem
                      </a>
                    )}
                    {!rec.image && !rec.externalLink && (
                      <div className="w-full text-center py-2.5 text-sm text-slate-400 bg-slate-50 rounded-lg border border-slate-100 border-dashed">Sem documento anexado</div>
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