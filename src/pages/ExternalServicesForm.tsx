import { useState, useEffect, useRef } from 'react';
import { Save, AlertCircle, Clock, CheckCircle2, Bug, Camera, FileText, Loader2, Image as ImageIcon, X, CalendarOff, Edit2, Trash2, FileDown } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, orderBy, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

interface ServiceRecord {
  id: string;
  date: string;
  validUntil: string | null;
  type: string;
  company: string;
  observations: string;
  image: string | null;
  fileType?: 'image' | 'pdf' | null;
}

const getCurrentDateTimeLocal = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

export default function ExternalServicesForm() {
  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [editingId, setEditingId] = useState<string | null>(null);

  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [validUntil, setValidUntil] = useState('');
  const [serviceType, setServiceType] = useState('Controlo de Pragas');
  const [company, setCompany] = useState('');
  const [observations, setObservations] = useState('');
  
  // Estados para suportar Imagens e PDFs
  const [fileData, setFileData] = useState<string | null>(null);
  const [fileType, setFileType] = useState<'image' | 'pdf' | null>(null);
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AQUI! Menu atualizado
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
    const q = query(collection(db, 'external_services'), orderBy('date', 'desc'));
    const unsub = onSnapshot(q, (snapshot) => {
      const recs: ServiceRecord[] = [];
      snapshot.forEach((doc) => recs.push({ id: doc.id, ...doc.data() } as ServiceRecord));
      setRecords(recs);
      setIsLoading(false);
    });
    return () => unsub();
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');

    // Se for PDF
    if (file.type === 'application/pdf') {
      if (file.size > 800 * 1024) {
        setError('Este PDF é muito grande (máx. 800KB). Por favor, tire uma fotografia ao documento impresso.');
        return;
      }
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        setFileData(event.target?.result as string);
        setFileType('pdf');
      };
    } 
    // Se for Imagem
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
          
          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.6); 
          setFileData(compressedBase64);
          setFileType('image');
        };
      };
    } else {
      setError('Formato não suportado. Use apenas PDF ou Imagens (JPG/PNG).');
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setDatetime(getCurrentDateTimeLocal());
    setValidUntil('');
    setServiceType('Controlo de Pragas');
    setCompany('');
    setObservations('');
    setFileData(null);
    setFileType(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    
    if (!datetime || !company) {
      setError('A Data e a Empresa Prestadora são obrigatórias.');
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        date: new Date(datetime).toISOString(),
        validUntil: validUntil ? new Date(validUntil).toISOString() : null,
        type: serviceType,
        company,
        observations,
        image: fileData, // Guardamos no campo 'image' para manter compatibilidade com antigos
        fileType: fileType || 'image'
      };

      if (editingId) {
        await updateDoc(doc(db, 'external_services', editingId), payload);
        setSuccess('Certificado atualizado com sucesso!');
      } else {
        await addDoc(collection(db, 'external_services'), payload);
        setSuccess('Certificado guardado com sucesso!');
      }

      resetForm();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Erro ao guardar o documento. Tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (rec: ServiceRecord) => {
    setEditingId(rec.id);
    const d = new Date(rec.date);
    const offset = d.getTimezoneOffset() * 60000;
    setDatetime(new Date(d.getTime() - offset).toISOString().slice(0, 16));
    setValidUntil(rec.validUntil ? rec.validUntil.split('T')[0] : '');
    setServiceType(rec.type);
    setCompany(rec.company);
    setObservations(rec.observations || '');
    
    setFileData(rec.image);
    // Tenta perceber se é PDF ou Imagem com base no registo antigo
    if (rec.fileType) {
      setFileType(rec.fileType);
    } else if (rec.image && rec.image.startsWith('data:application/pdf')) {
      setFileType('pdf');
    } else {
      setFileType('image');
    }
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Tem a certeza que quer apagar permanentemente este documento?')) {
      try { await deleteDoc(doc(db, 'external_services', id)); } catch (err) { console.error(err); }
    }
  };

  const downloadPDF = (base64Data: string, companyName: string) => {
    const link = document.createElement("a");
    link.href = base64Data;
    link.download = `Certificado_${companyName.replace(/\s+/g, '_')}.pdf`;
    link.click();
  };

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Serviços Externos e Certificados</h1>
        <p className="text-slate-500">Registe visitas e receba alertas automáticos de validade.</p>
      </div>

      {selectedImage && (
        <div className="fixed inset-0 bg-slate-900/90 flex items-center justify-center z-50 p-4" onClick={() => setSelectedImage(null)}>
          <div className="relative max-w-3xl w-full">
            <button className="absolute -top-10 right-0 text-white hover:text-red-400 p-2"><X size={32} /></button>
            <img src={selectedImage} alt="Certificado" className="w-full h-auto max-h-[85vh] object-contain rounded-lg shadow-2xl" />
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className={`space-y-6 mb-10 transition-colors duration-300 ${editingId ? 'ring-4 ring-indigo-500/20 rounded-xl' : ''}`}>
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <div className="flex justify-between items-center mb-4 border-b pb-2">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <FileText className="text-indigo-500" /> 
              {editingId ? 'A Editar Documento Existente' : 'Detalhes do Serviço'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-sm font-bold text-slate-500 hover:text-red-600 flex items-center gap-1 bg-slate-100 px-3 py-1 rounded-lg">
                <X size={16} /> Cancelar Edição
              </button>
            )}
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-2">
                <Clock size={16} className="text-slate-400" /> Data da Visita *
              </label>
              <input type="datetime-local" className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-2">
                <CalendarOff size={16} className="text-orange-400" /> Válido Até (Alerta)
              </label>
              <input type="date" className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de Serviço *</label>
              <select className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-medium bg-slate-50" value={serviceType} onChange={(e) => setServiceType(e.target.value)}>
                {serviceTypes.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-700 mb-1">Empresa Prestadora (Ex: PA-control) *</label>
            <input type="text" placeholder="Nome da empresa" className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={company} onChange={(e) => setCompany(e.target.value)} />
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-700 mb-1">Observações (Opcional)</label>
            <input type="text" placeholder="Ex: Substituição das armadilhas da cozinha." className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={observations} onChange={(e) => setObservations(e.target.value)} />
          </div>

          <div className="mt-6 p-4 border-2 border-dashed border-indigo-200 rounded-xl bg-indigo-50/50">
            <label className="block text-sm font-bold text-indigo-900 mb-3 flex items-center gap-2">
              <Camera className="text-indigo-600" /> Anexar Ficheiro (Foto ou PDF)
            </label>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <label className="cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold transition-colors shadow-sm flex items-center gap-2">
                <Camera size={18} /> {fileData ? 'Substituir Anexo' : 'Tirar Foto / Anexar PDF'}
                <input type="file" accept="image/*,application/pdf" capture="environment" className="hidden" onChange={handleFileUpload} ref={fileInputRef} />
              </label>
              
              {fileData && (
                <div className="flex items-center gap-3 bg-white p-2 rounded-lg border border-indigo-100 shadow-sm">
                  {fileType === 'image' ? (
                    <img src={fileData} alt="Preview" className="h-12 w-12 object-cover rounded cursor-pointer border" onClick={() => setSelectedImage(fileData)} />
                  ) : (
                    <div className="h-12 w-12 bg-red-100 text-red-600 rounded flex items-center justify-center border border-red-200"><FileText size={24}/></div>
                  )}
                  <span className="text-xs text-emerald-600 font-bold flex items-center gap-1"><CheckCircle2 size={14}/> {fileType === 'pdf' ? 'PDF Anexado' : 'Imagem Anexada'}</span>
                  <button type="button" onClick={() => {setFileData(null); setFileType(null); if(fileInputRef.current) fileInputRef.current.value = '';}} className="p-1 text-slate-400 hover:text-red-500"><X size={16}/></button>
                </div>
              )}
            </div>
            <p className="text-xs text-indigo-400 mt-2">Dica: Se estiver num telemóvel, o botão abrirá diretamente a sua câmara fotográfica. Também pode selecionar PDFs até 800KB.</p>
          </div>
        </div>

        {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-3 text-sm"><AlertCircle size={20} /><p className="font-bold">{error}</p></div>}
        {success && <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-center gap-3 text-sm"><CheckCircle2 size={20} /><p className="font-bold">{success}</p></div>}

        <div className="flex justify-end gap-3">
          {editingId && (
            <button type="button" onClick={resetForm} className="px-6 py-3 bg-slate-200 text-slate-700 font-bold rounded-lg hover:bg-slate-300 transition-colors">
              Cancelar
            </button>
          )}
          <button type="submit" disabled={isSubmitting} className="px-8 py-3 w-full sm:w-auto bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-md">
            {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} 
            {editingId ? 'Guardar Alterações' : 'Guardar Documento'}
          </button>
        </div>
      </form>

      {/* HISTÓRICO DE CERTIFICADOS */}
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
              const isPdf = rec.fileType === 'pdf' || (rec.image && rec.image.startsWith('data:application/pdf'));

              return (
                <div key={rec.id} className={`bg-white p-5 rounded-xl border shadow-sm hover:shadow-md transition-shadow ${isExpired ? 'border-red-300 bg-red-50' : 'border-slate-200'}`}>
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
                  
                  {rec.image ? (
                    isPdf ? (
                      <button onClick={() => downloadPDF(rec.image!, rec.company)} className="mt-2 w-full flex items-center justify-center gap-2 bg-red-50 hover:bg-red-100 text-red-700 py-2.5 rounded-lg text-sm font-bold border border-red-200 transition-colors">
                        <FileDown size={16} /> Descarregar PDF Original
                      </button>
                    ) : (
                      <button onClick={() => setSelectedImage(rec.image)} className="mt-2 w-full flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 py-2.5 rounded-lg text-sm font-bold border border-slate-200 transition-colors">
                        <ImageIcon size={16} /> Ver Fotografia
                      </button>
                    )
                  ) : (
                    <div className="mt-2 w-full text-center py-2.5 text-sm text-slate-400 bg-slate-50 rounded-lg border border-slate-100 border-dashed">Sem anexo</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}