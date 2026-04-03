import { useState, useEffect, useRef } from 'react';
import { Save, AlertCircle, Clock, CheckCircle2, Bug, Camera, FileText, Loader2, Image as ImageIcon, X } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';

interface ServiceRecord {
  id: string;
  date: string;
  type: string;
  company: string;
  observations: string;
  image: string | null;
}

const getCurrentDateTimeLocal = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

export default function ExternalServicesForm() {
  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [datetime, setDatetime] = useState(getCurrentDateTimeLocal());
  const [serviceType, setServiceType] = useState('Controlo de Pragas');
  const [company, setCompany] = useState('');
  const [observations, setObservations] = useState('');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const serviceTypes = [
    'Controlo de Pragas (Desratização/Desbaratização)',
    'Inspeção de Gás',
    'Limpeza de Exaustores / Chaminés',
    'Análise de Águas',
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

  // Motor de compressão de imagem para não rebentar a base de dados
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('A imagem é muito grande. Tente tirar uma foto com menos resolução.');
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800; // Reduz o tamanho da imagem
        const scaleSize = MAX_WIDTH / img.width;
        canvas.width = MAX_WIDTH;
        canvas.height = img.height * scaleSize;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        // Comprime a 60% de qualidade JPEG
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.6); 
        setImageBase64(compressedBase64);
      };
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    if (!datetime || !company) {
      setError('A Data e a Empresa Prestadora são obrigatórias.');
      return;
    }

    setIsSubmitting(true);

    try {
      await addDoc(collection(db, 'external_services'), {
        date: new Date(datetime).toISOString(),
        type: serviceType,
        company,
        observations,
        image: imageBase64
      });

      setSuccess('Certificado guardado com sucesso!');
      setCompany('');
      setObservations('');
      setImageBase64(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Erro ao guardar o documento. Tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Serviços Externos e Certificados</h1>
        <p className="text-slate-500">Registe visitas de controlo de pragas, gás, água e guarde fotos dos certificados.</p>
      </div>

      {/* Visualizador de Imagem em Ecrã Inteiro */}
      {selectedImage && (
        <div className="fixed inset-0 bg-slate-900/90 flex items-center justify-center z-50 p-4" onClick={() => setSelectedImage(null)}>
          <div className="relative max-w-3xl w-full">
            <button className="absolute -top-10 right-0 text-white hover:text-red-400 p-2"><X size={32} /></button>
            <img src={selectedImage} alt="Certificado" className="w-full h-auto max-h-[85vh] object-contain rounded-lg shadow-2xl" />
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 mb-10">
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b pb-2">
            <FileText className="text-indigo-500" /> Detalhes do Serviço
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-2">
                <Clock size={16} className="text-slate-400" /> Data e Hora da Visita *
              </label>
              <input type="datetime-local" className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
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
              <Camera className="text-indigo-600" /> Anexar Foto do Certificado
            </label>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <label className="cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold transition-colors shadow-sm flex items-center gap-2">
                <Camera size={18} /> Tirar Foto / Anexar
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleImageUpload} ref={fileInputRef} />
              </label>
              
              {imageBase64 && (
                <div className="flex items-center gap-3 bg-white p-2 rounded-lg border border-indigo-100 shadow-sm">
                  <img src={imageBase64} alt="Preview" className="h-12 w-12 object-cover rounded cursor-pointer border" onClick={() => setSelectedImage(imageBase64)} />
                  <span className="text-xs text-emerald-600 font-bold flex items-center gap-1"><CheckCircle2 size={14}/> Imagem pronta</span>
                  <button type="button" onClick={() => {setImageBase64(null); if(fileInputRef.current) fileInputRef.current.value = '';}} className="p-1 text-slate-400 hover:text-red-500"><X size={16}/></button>
                </div>
              )}
            </div>
            <p className="text-xs text-indigo-400 mt-2">Dica: Se estiver num telemóvel, o botão abrirá diretamente a sua câmara fotográfica.</p>
          </div>
        </div>

        {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-3 text-sm"><AlertCircle size={20} /><p className="font-bold">{error}</p></div>}
        {success && <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-center gap-3 text-sm"><CheckCircle2 size={20} /><p className="font-bold">{success}</p></div>}

        <div className="flex justify-end">
          <button type="submit" disabled={isSubmitting} className="px-8 py-3 w-full sm:w-auto bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-md">
            {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} Guardar Documento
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
            {records.map(rec => (
              <div key={rec.id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start mb-2">
                  <span className="bg-indigo-100 text-indigo-800 text-xs font-bold px-2.5 py-1 rounded-full">{rec.type}</span>
                  <span className="text-xs text-slate-400 font-medium">{new Date(rec.date).toLocaleDateString('pt-PT')}</span>
                </div>
                <h3 className="font-bold text-slate-800 mb-1">{rec.company}</h3>
                {rec.observations && <p className="text-sm text-slate-600 mb-4 line-clamp-2">Obs: {rec.observations}</p>}
                
                {rec.image ? (
                  <button onClick={() => setSelectedImage(rec.image)} className="mt-2 w-full flex items-center justify-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-700 py-2 rounded-lg text-sm font-bold border border-slate-200 transition-colors">
                    <ImageIcon size={16} /> Ver Documento Original
                  </button>
                ) : (
                  <div className="mt-2 w-full text-center py-2 text-sm text-slate-400 bg-slate-50 rounded-lg border border-slate-100 border-dashed">
                    Sem imagem anexada
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}