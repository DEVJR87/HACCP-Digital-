import { useState, useEffect, useRef } from 'react';
import { Save, AlertCircle, CheckCircle2, FileText, Loader2, Image as ImageIcon, X, Edit2, Trash2, Building, Upload, FileDown } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, orderBy, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

interface TechnicalSheet {
  id: string;
  date: string;
  product: string;
  supplier: string;
  fileData: string | null;
  fileType: 'image' | 'pdf' | null;
}

export default function TechnicalSheets() {
  const [records, setRecords] = useState<TechnicalSheet[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [editingId, setEditingId] = useState<string | null>(null);

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [product, setProduct] = useState('');
  const [supplier, setSupplier] = useState('');
  const [fileData, setFileData] = useState<string | null>(null);
  const [fileType, setFileType] = useState<'image' | 'pdf' | null>(null);
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = query(collection(db, 'technical_sheets'), orderBy('product', 'asc'));
    const unsub = onSnapshot(q, (snapshot) => {
      const recs: TechnicalSheet[] = [];
      snapshot.forEach((doc) => recs.push({ id: doc.id, ...doc.data() } as TechnicalSheet));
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
      if (file.size > 800 * 1024) { // Limite de 800KB para PDF
        setError('Este PDF é muito grande para a base de dados (máx. 800KB). Por favor, tire uma fotografia à ficha com o telemóvel.');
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
          const MAX_WIDTH = 1000; // Comprime a imagem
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
    setDate(new Date().toISOString().split('T')[0]);
    setProduct('');
    setSupplier('');
    setFileData(null);
    setFileType(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    
    if (!product || !supplier) {
      setError('O Produto e o Fornecedor são obrigatórios.');
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        date,
        product,
        supplier,
        fileData,
        fileType
      };

      if (editingId) {
        await updateDoc(doc(db, 'technical_sheets', editingId), payload);
        setSuccess('Ficha Técnica atualizada com sucesso!');
      } else {
        await addDoc(collection(db, 'technical_sheets'), payload);
        setSuccess('Ficha Técnica guardada com sucesso!');
      }

      resetForm();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Erro ao guardar o documento. Tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (rec: TechnicalSheet) => {
    setEditingId(rec.id);
    setDate(rec.date);
    setProduct(rec.product);
    setSupplier(rec.supplier);
    setFileData(rec.fileData);
    setFileType(rec.fileType);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Tem a certeza que quer apagar permanentemente esta Ficha Técnica?')) {
      try { await deleteDoc(doc(db, 'technical_sheets', id)); } catch (err) {}
    }
  };

  const downloadPDF = (base64Data: string, productName: string) => {
    const link = document.createElement("a");
    link.href = base64Data;
    link.download = `Ficha_Tecnica_${productName.replace(/\s+/g, '_')}.pdf`;
    link.click();
  };

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Fichas Técnicas</h1>
        <p className="text-slate-500">Registe e anexe as fichas técnicas e de segurança (PDF ou Fotografia) dos seus produtos.</p>
      </div>

      {selectedImage && (
        <div className="fixed inset-0 bg-slate-900/90 flex items-center justify-center z-50 p-4" onClick={() => setSelectedImage(null)}>
          <div className="relative max-w-3xl w-full">
            <button className="absolute -top-10 right-0 text-white hover:text-red-400 p-2"><X size={32} /></button>
            <img src={selectedImage} alt="Ficha Técnica" className="w-full h-auto max-h-[85vh] object-contain rounded-lg shadow-2xl" />
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className={`space-y-6 mb-10 transition-colors duration-300 ${editingId ? 'ring-4 ring-cyan-500/20 rounded-xl' : ''}`}>
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          <div className="flex justify-between items-center mb-4 border-b pb-2">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <FileText className="text-cyan-600" /> 
              {editingId ? 'A Editar Ficha Técnica' : 'Dados do Produto'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-sm font-bold text-slate-500 hover:text-red-600 flex items-center gap-1 bg-slate-100 px-3 py-1 rounded-lg">
                <X size={16} /> Cancelar Edição
              </button>
            )}
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-2">
                Nome do Produto *
              </label>
              <input type="text" placeholder="Ex: Lixívia Desinfetante Xpto" className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-cyan-500 outline-none" value={product} onChange={(e) => setProduct(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-2">
                <Building size={16} className="text-slate-400" /> Empresa / Fornecedor *
              </label>
              <input type="text" placeholder="Ex: Makro, Diversey, etc." className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-cyan-500 outline-none" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-700 mb-1">Data de Inserção / Atualização</label>
            <input type="date" className="w-full md:w-1/2 p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-cyan-500 outline-none" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>

          <div className="mt-6 p-4 border-2 border-dashed border-cyan-200 rounded-xl bg-cyan-50/50">
            <label className="block text-sm font-bold text-cyan-900 mb-3 flex items-center gap-2">
              <Upload className="text-cyan-600" /> Anexar Ficha (PDF ou Fotografia)
            </label>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <label className="cursor-pointer bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold transition-colors shadow-sm flex items-center gap-2">
                <Upload size={18} /> {fileData ? 'Substituir Anexo' : 'Escolher Ficheiro'}
                <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleFileUpload} ref={fileInputRef} />
              </label>
              
              {fileData && (
                <div className="flex items-center gap-3 bg-white p-2 rounded-lg border border-cyan-100 shadow-sm">
                  {fileType === 'image' ? (
                    <img src={fileData} alt="Preview" className="h-10 w-10 object-cover rounded cursor-pointer border" onClick={() => setSelectedImage(fileData)} />
                  ) : (
                    <div className="h-10 w-10 bg-red-100 text-red-600 rounded flex items-center justify-center border border-red-200"><FileText size={20}/></div>
                  )}
                  <span className="text-xs text-emerald-600 font-bold flex items-center gap-1"><CheckCircle2 size={14}/> {fileType === 'pdf' ? 'PDF Anexado' : 'Imagem Anexada'}</span>
                  <button type="button" onClick={() => {setFileData(null); setFileType(null); if(fileInputRef.current) fileInputRef.current.value = '';}} className="p-1 text-slate-400 hover:text-red-500"><X size={16}/></button>
                </div>
              )}
            </div>
            <p className="text-xs text-cyan-600 mt-2 font-medium">Nota: Se tiver o PDF no telemóvel/PC, pode selecioná-lo (máx. 800KB). Caso contrário, tire uma foto nítida às folhas de papel.</p>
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
          <button type="submit" disabled={isSubmitting} className="px-8 py-3 w-full sm:w-auto bg-cyan-600 text-white font-bold rounded-lg hover:bg-cyan-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-md">
            {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} 
            {editingId ? 'Guardar Alterações' : 'Guardar Ficha Técnica'}
          </button>
        </div>
      </form>

      {/* ARQUIVO DE FICHAS TÉCNICAS */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><FileText className="text-slate-700"/> Arquivo de Fichas</h2>
        {isLoading ? (
          <div className="text-center p-8 text-slate-500 flex justify-center"><Loader2 className="animate-spin" /></div>
        ) : records.length === 0 ? (
          <div className="bg-white p-8 text-center rounded-xl border border-slate-100 text-slate-500">Ainda não tem fichas técnicas guardadas.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {records.map(rec => (
              <div key={rec.id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-xs text-slate-400 font-medium">Atualizado a: {new Date(rec.date).toLocaleDateString('pt-PT')}</span>
                  <div className="flex items-center gap-1">
                    <button onClick={() => handleEdit(rec)} className="p-1.5 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded transition-colors" title="Editar"><Edit2 size={14}/></button>
                    <button onClick={() => handleDelete(rec.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors" title="Apagar"><Trash2 size={14}/></button>
                  </div>
                </div>
                
                <h3 className="font-bold text-slate-800 text-lg leading-tight mb-1">{rec.product}</h3>
                <p className="text-sm font-medium text-cyan-700 flex items-center gap-1.5 mb-4"><Building size={14}/> {rec.supplier}</p>
                
                {rec.fileData ? (
                  rec.fileType === 'pdf' ? (
                    <button onClick={() => downloadPDF(rec.fileData!, rec.product)} className="w-full flex items-center justify-center gap-2 bg-red-50 hover:bg-red-100 text-red-700 py-2.5 rounded-lg text-sm font-bold border border-red-200 transition-colors">
                      <FileDown size={16} /> Descarregar PDF
                    </button>
                  ) : (
                    <button onClick={() => setSelectedImage(rec.fileData)} className="w-full flex items-center justify-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-700 py-2.5 rounded-lg text-sm font-bold border border-slate-200 transition-colors">
                      <ImageIcon size={16} /> Ver Fotografia
                    </button>
                  )
                ) : (
                  <div className="w-full text-center py-2.5 text-sm text-slate-400 bg-slate-50 rounded-lg border border-slate-100 border-dashed">Sem anexo</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}