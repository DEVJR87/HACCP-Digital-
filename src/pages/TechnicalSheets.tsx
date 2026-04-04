import { useState, useEffect, useRef } from 'react';
import { Save, AlertCircle, CheckCircle2, FileText, Loader2, Image as ImageIcon, X, Edit2, Trash2, Building, Upload, FileDown, FileArchive, Link as LinkIcon, ExternalLink } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, doc, updateDoc, deleteDoc } from 'firebase/firestore'; // <-- where adicionado, orderBy removido
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext'; // <-- 1. IMPORTAMOS O CÉREBRO AQUI

interface TechnicalSheet {
  id: string;
  date: string;
  product: string;
  supplier: string;
  fileData: string | null;
  fileType: 'image' | 'pdf' | 'zip' | null;
  externalLink?: string; 
}

export default function TechnicalSheets() {
  const { companyId } = useAuth(); // <-- 2. PUXAMOS O CARIMBO DA EMPRESA

  const [records, setRecords] = useState<TechnicalSheet[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [editingId, setEditingId] = useState<string | null>(null);

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [product, setProduct] = useState('');
  const [supplier, setSupplier] = useState('');
  const [fileData, setFileData] = useState<string | null>(null);
  const [fileType, setFileType] = useState<'image' | 'pdf' | 'zip' | null>(null);
  const [externalLink, setExternalLink] = useState(''); 
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!companyId) return; // Se não tem carimbo, aguarda.

    // 3. FILTRO: Pede ao Firebase SÓ as fichas desta empresa
    const q = query(collection(db, 'technical_sheets'), where('companyId', '==', companyId));
    
    const unsub = onSnapshot(q, (snapshot) => {
      const recs: TechnicalSheet[] = [];
      snapshot.forEach((doc) => recs.push({ id: doc.id, ...doc.data() } as TechnicalSheet));
      
      // TRUQUE ANTI-ERRO: Ordenamos os produtos por ordem alfabética aqui na aplicação!
      recs.sort((a, b) => a.product.localeCompare(b.product));
      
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
        setError('Este PDF tem mais de 800KB. Por favor, coloque-o no Google Drive e use a caixa de "Link da Nuvem" abaixo.');
        return;
      }
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        setFileData(event.target?.result as string);
        setFileType('pdf');
      };
    } 
    else if (file.type === 'application/zip' || file.type === 'application/x-zip-compressed' || file.name.endsWith('.zip')) {
      if (file.size > 800 * 1024) { 
        setError('Este ficheiro ZIP tem mais de 800KB. Por favor, coloque-o no Google Drive e use a caixa de "Link da Nuvem" abaixo.');
        return;
      }
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        setFileData(event.target?.result as string);
        setFileType('zip');
      };
    }
    else if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 1000; 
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
      setError('Formato não suportado. Use apenas PDF, ZIP ou Imagens (JPG/PNG).');
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setDate(new Date().toISOString().split('T')[0]);
    setProduct('');
    setSupplier('');
    setFileData(null);
    setFileType(null);
    setExternalLink('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    
    if (!product || !supplier) {
      setError('O Produto/Lote e o Fornecedor são obrigatórios.');
      return;
    }

    setIsSubmitting(true);

    try {
      // 4. CARIMBO: Associa a ficha técnica à sua empresa
      const payload = {
        companyId: companyId,
        date,
        product,
        supplier,
        fileData,
        fileType,
        externalLink: externalLink.trim()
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
    setExternalLink(rec.externalLink || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Tem a certeza que quer apagar permanentemente este documento?')) {
      try { await deleteDoc(doc(db, 'technical_sheets', id)); } catch (err) {}
    }
  };

  const downloadFile = (base64Data: string, productName: string, type: 'pdf' | 'zip') => {
    const link = document.createElement("a");
    link.href = base64Data;
    const extension = type === 'pdf' ? 'pdf' : 'zip';
    link.download = `Documento_${productName.replace(/\s+/g, '_')}.${extension}`;
    link.click();
  };

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Fichas Técnicas e de Segurança</h1>
        <p className="text-slate-500">Registe e anexe as fichas dos seus produtos (Anexo direto ou Link do Google Drive).</p>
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
              {editingId ? 'A Editar Documento' : 'Dados do Produto / Lote de Fichas'}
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
                Nome do Produto ou Coleção *
              </label>
              <input type="text" placeholder="Ex: Lixívia Xpto ou Fichas Diversey 2026" className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-cyan-500 outline-none" value={product} onChange={(e) => setProduct(e.target.value)} />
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
            <div className="p-4 border-2 border-dashed border-cyan-200 rounded-xl bg-cyan-50/50 flex flex-col justify-center">
              <label className="block text-sm font-bold text-cyan-900 mb-3 flex items-center gap-2">
                <Upload className="text-cyan-600" /> Ficheiros Leves (&lt; 800KB)
              </label>
              
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <label className="cursor-pointer bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold transition-colors shadow-sm flex items-center gap-2">
                  <Upload size={18} /> {fileData ? 'Substituir' : 'Escolher Ficheiro'}
                  <input type="file" accept="image/*,application/pdf,.zip,application/zip" className="hidden" onChange={handleFileUpload} ref={fileInputRef} />
                </label>
                
                {fileData && (
                  <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-cyan-100 shadow-sm">
                    {fileType === 'image' ? <ImageIcon size={20} className="text-emerald-600"/> : fileType === 'zip' ? <FileArchive size={20} className="text-amber-600"/> : <FileText size={20} className="text-red-600"/>}
                    <span className="text-xs text-emerald-600 font-bold whitespace-nowrap">Anexado!</span>
                    <button type="button" onClick={() => {setFileData(null); setFileType(null); if(fileInputRef.current) fileInputRef.current.value = '';}} className="p-1 text-slate-400 hover:text-red-500"><X size={16}/></button>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-2 border-slate-200 rounded-xl bg-slate-50 flex flex-col justify-center">
              <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
                <LinkIcon size={18} className="text-blue-500" /> Ficheiros Pesados (&gt; 800KB)
              </label>
              <p className="text-xs text-slate-500 mb-3">Cole aqui o link do seu Google Drive, OneDrive ou Dropbox para documentos grandes.</p>
              <input 
                type="url" 
                placeholder="Ex: https://drive.google.com/file/d/12345..." 
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" 
                value={externalLink} 
                onChange={(e) => setExternalLink(e.target.value)} 
              />
            </div>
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

      <div>
        <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><FileText className="text-slate-700"/> Arquivo de Fichas</h2>
        {isLoading ? (
          <div className="text-center p-8 text-slate-500 flex justify-center"><Loader2 className="animate-spin" /></div>
        ) : records.length === 0 ? (
          <div className="bg-white p-8 text-center rounded-xl border border-slate-100 text-slate-500">Ainda não tem fichas técnicas guardadas.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {records.map(rec => (
              <div key={rec.id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-xs text-slate-400 font-medium">Atualizado a: {new Date(rec.date).toLocaleDateString('pt-PT')}</span>
                  <div className="flex items-center gap-1">
                    <button onClick={() => handleEdit(rec)} className="p-1.5 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded transition-colors" title="Editar"><Edit2 size={14}/></button>
                    <button onClick={() => handleDelete(rec.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors" title="Apagar"><Trash2 size={14}/></button>
                  </div>
                </div>
                
                <h3 className="font-bold text-slate-800 text-lg leading-tight mb-1">{rec.product}</h3>
                <p className="text-sm font-medium text-cyan-700 flex items-center gap-1.5 mb-4"><Building size={14}/> {rec.supplier}</p>
                
                <div className="mt-auto space-y-2">
                  {rec.fileData && (
                    rec.fileType === 'pdf' || rec.fileType === 'zip' ? (
                      <button onClick={() => downloadFile(rec.fileData!, rec.product, rec.fileType as 'pdf' | 'zip')} className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold border transition-colors ${rec.fileType === 'zip' ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200' : 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200'}`}>
                        {rec.fileType === 'zip' ? <FileArchive size={16} /> : <FileDown size={16} />} 
                        Descarregar {rec.fileType === 'zip' ? 'ZIP' : 'PDF'}
                      </button>
                    ) : (
                      <button onClick={() => setSelectedImage(rec.fileData)} className="w-full flex items-center justify-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-700 py-2.5 rounded-lg text-sm font-bold border border-slate-200 transition-colors">
                        <ImageIcon size={16} /> Ver Fotografia
                      </button>
                    )
                  )}

                  {rec.externalLink && (
                    <a href={rec.externalLink} target="_blank" rel="noopener noreferrer" className="w-full flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-700 py-2.5 rounded-lg text-sm font-bold border border-blue-200 transition-colors">
                      <ExternalLink size={16} /> Abrir Link da Nuvem
                    </a>
                  )}

                  {!rec.fileData && !rec.externalLink && (
                    <div className="w-full text-center py-2.5 text-sm text-slate-400 bg-slate-50 rounded-lg border border-slate-100 border-dashed">Sem anexo</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}