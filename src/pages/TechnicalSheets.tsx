import React, { useState, useEffect, useRef } from 'react';
import { Save, AlertCircle, CheckCircle2, FileText, Loader2, Image as ImageIcon, X, Edit2, Trash2, Building, Upload, FileDown, FileArchive, Link as LinkIcon, ExternalLink, UtensilsCrossed, FileWarning, Info, Wand2, ShieldCheck } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, where, doc, updateDoc, deleteDoc } from 'firebase/firestore'; 
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext'; 
import { generateAllergensReport } from '../lib/pdfGenerator';

interface TechnicalSheet {
  id: string;
  date: string;
  product: string;
  supplier: string;
  fileData: string | null;
  fileType: 'image' | 'pdf' | 'zip' | null;
  externalLink?: string; 
}

interface AllergenSheet {
  id: string;
  category: string;
  dishName: string;
  ingredients: string;
  allergens: number[];
}

const ALLERGENS_LIST = [
  { id: 1, label: 'Glúten' },
  { id: 2, label: 'Crustáceos' },
  { id: 3, label: 'Ovos' },
  { id: 4, label: 'Peixes' },
  { id: 5, label: 'Amendoins' },
  { id: 6, label: 'Soja' },
  { id: 7, label: 'Leite / Lactose' },
  { id: 8, label: 'Casca Rija' },
  { id: 9, label: 'Aipo' },
  { id: 10, label: 'Mostarda' },
  { id: 11, label: 'Sésamo' },
  { id: 12, label: 'Sulfitos' },
  { id: 13, label: 'Tremoço' },
  { id: 14, label: 'Moluscos' }
];

const ALLERGEN_KEYWORDS: Record<number, string[]> = {
  1: ['pão', 'farinha', 'trigo', 'massa', 'bolacha', 'tosta', 'cerveja', 'aveia', 'centeio', 'cevada', 'seitan', 'macarrão', 'esparguete', 'pizzas', 'pizza', 'baguete', 'pao', 'broa'],
  2: ['camarão', 'lagosta', 'sapateira', 'caranguejo', 'lavagante', 'gambas', 'santola', 'crustáceo', 'crustaceo'],
  3: ['ovo', 'ovos', 'maionese', 'clara', 'gema', 'omelete', 'mexido', 'estrelado'],
  4: ['peixe', 'atum', 'bacalhau', 'salmão', 'pescada', 'sardinha', 'robalo', 'dourada', 'corvina', 'linguado', 'peixe-espada', 'tamboril', 'cherne'],
  5: ['amendoim', 'amendoins'],
  6: ['soja', 'tofu', 'shoyu'],
  7: ['leite', 'queijo', 'manteiga', 'natas', 'iogurte', 'lactose', 'requeijão', 'mascarpone', 'mozzarella', 'parmesão', 'cheddar', 'condensado', 'bechamel'],
  8: ['noz', 'nozes', 'amêndoa', 'amêndoas', 'avelã', 'avelãs', 'caju', 'cajus', 'pistácio', 'pistácios', 'castanha', 'castanhas', 'macadâmia', 'pinhão', 'pinhões'],
  9: ['aipo'],
  10: ['mostarda', 'dijon'],
  11: ['sésamo', 'gergelim'],
  12: ['vinho', 'vinagre', 'sulfito', 'sulfitos', 'balsâmico'],
  13: ['tremoço', 'tremoços'],
  14: ['polvo', 'lula', 'lulas', 'choco', 'chocos', 'mexilhão', 'amêijoa', 'amêijoas', 'ostra', 'ostras', 'berbigão', 'búzios', 'vieira', 'vieiras', 'molusco']
};

export default function TechnicalSheets() {
  const { companyId } = useAuth(); 

  const [activeTab, setActiveTab] = useState<'allergens' | 'suppliers'>('allergens');

  // ABA 1
  const [records, setRecords] = useState<TechnicalSheet[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [product, setProduct] = useState('');
  const [supplier, setSupplier] = useState('');
  const [fileData, setFileData] = useState<string | null>(null);
  const [fileToUpload, setFileToUpload] = useState<File | null>(null);
  const [fileType, setFileType] = useState<'image' | 'pdf' | 'zip' | null>(null);
  const [externalLink, setExternalLink] = useState(''); 
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ABA 2
  const [allergenRecords, setAllergenRecords] = useState<AllergenSheet[]>([]);
  const [isAllergensLoading, setIsAllergensLoading] = useState(true);
  const [editingAllergenId, setEditingAllergenId] = useState<string | null>(null);
  const [dishCategory, setDishCategory] = useState('Pratos Principais');
  const [dishName, setDishName] = useState('');
  const [dishIngredients, setDishIngredients] = useState('');
  const [selectedAllergens, setSelectedAllergens] = useState<number[]>([]);
  const [isExportingPDF, setIsExportingPDF] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // NOVOS MODAIS DE ELIMINAÇÃO
  const [allergenToDelete, setAllergenToDelete] = useState<AllergenSheet | null>(null);
  const [docToDelete, setDocToDelete] = useState<TechnicalSheet | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!companyId) return; 
    const q = query(collection(db, 'technical_sheets'), where('companyId', '==', companyId));
    const unsub = onSnapshot(q, (snapshot) => {
      const recs: TechnicalSheet[] = [];
      snapshot.forEach((doc) => recs.push({ id: doc.id, ...doc.data() } as TechnicalSheet));
      recs.sort((a, b) => a.product.localeCompare(b.product));
      setRecords(recs);
      setIsLoading(false);
    });
    return () => unsub();
  }, [companyId]);

  useEffect(() => {
    if (!companyId) return; 
    const q = query(collection(db, 'allergen_sheets'), where('companyId', '==', companyId));
    const unsub = onSnapshot(q, (snapshot) => {
      const recs: AllergenSheet[] = [];
      snapshot.forEach((doc) => recs.push({ id: doc.id, ...doc.data() } as AllergenSheet));
      recs.sort((a, b) => a.dishName.localeCompare(b.dishName));
      setAllergenRecords(recs);
      setIsAllergensLoading(false);
    });
    return () => unsub();
  }, [companyId]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.type === 'application/pdf') {
      if (file.size > 800 * 1024) { setError('PDF muito grande. Use link do Google Drive.'); return; }
      setFileToUpload(file);
      const reader = new FileReader(); reader.readAsDataURL(file);
      reader.onload = (e) => { setFileData(e.target?.result as string); setFileType('pdf'); };
    } 
    else if (file.type === 'application/zip' || file.type === 'application/x-zip-compressed' || file.name.endsWith('.zip')) {
      if (file.size > 800 * 1024) { setError('ZIP muito grande. Use link do Google Drive.'); return; }
      setFileToUpload(file);
      const reader = new FileReader(); reader.readAsDataURL(file);
      reader.onload = (e) => { setFileData(e.target?.result as string); setFileType('zip'); };
    }
    else if (file.type.startsWith('image/')) {
      setFileToUpload(file);
      const reader = new FileReader(); reader.readAsDataURL(file);
      reader.onload = (e) => {
        const img = new Image(); img.src = e.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 1000; const scaleSize = MAX_WIDTH / img.width;
          canvas.width = MAX_WIDTH; canvas.height = img.height * scaleSize;
          const ctx = canvas.getContext('2d'); ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
          setFileData(canvas.toDataURL('image/jpeg', 0.6)); setFileType('image');
        };
      };
    } else { setError('Formato não suportado.'); }
  };

  const resetForm1 = () => {
    setEditingId(null); setDate(new Date().toISOString().split('T')[0]); setProduct(''); setSupplier('');
    setFileData(null); setFileToUpload(null); setFileType(null); setExternalLink(''); if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit1 = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setSuccess('');
    if (!product || !supplier) { setError('O Produto/Lote e o Fornecedor são obrigatórios.'); return; }
    setIsSubmitting(true);
    try {
      let finalImageUrl = fileData;

      if (fileToUpload) {
        const fileExtension = fileToUpload.name.split('.').pop();
        const fileName = `technical_sheets/${companyId}/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExtension}`;
        const storageRef = ref(storage, fileName);
        await uploadBytes(storageRef, fileToUpload);
        finalImageUrl = await getDownloadURL(storageRef);
      }

      const payload = { companyId, date, product, supplier, fileData: finalImageUrl, fileType, externalLink: externalLink.trim() };
      if (editingId) { await updateDoc(doc(db, 'technical_sheets', editingId), payload); setSuccess('Atualizado com sucesso!'); } 
      else { await addDoc(collection(db, 'technical_sheets'), payload); setSuccess('Guardado com sucesso!'); }
      resetForm1(); setTimeout(() => setSuccess(''), 3000);
    } catch (err) { setError('Erro ao guardar.'); } finally { setIsSubmitting(false); }
  };

  const confirmDeleteDoc = async () => {
    if (!docToDelete) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, 'technical_sheets', docToDelete.id));
      setDocToDelete(null);
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeleting(false);
    }
  };

  const toggleAllergen = (id: number) => {
    setSelectedAllergens(prev => prev.includes(id) ? prev.filter(a => a !== id) : [...prev, id]);
  };

  const autoDetectAllergens = () => {
    setError('');
    const removeAccents = (str: string) => str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const textToAnalyze = removeAccents(dishName + " " + dishIngredients);
    
    const detectedIds = new Set<number>(selectedAllergens); 
    let matchFound = false;

    Object.entries(ALLERGEN_KEYWORDS).forEach(([idStr, keywords]) => {
      const id = parseInt(idStr);
      const isMatch = keywords.some(kw => {
        const kwAcc = removeAccents(kw);
        const regex = new RegExp(`\\b${kwAcc}\\b`, 'i');
        return regex.test(textToAnalyze);
      });
      
      if (isMatch) {
        detectedIds.add(id);
        matchFound = true;
      }
    });

    if (matchFound) {
      setSelectedAllergens(Array.from(detectedIds));
      setSuccess('✨ Alergénios detetados com sucesso pelas palavras que escreveu!');
      setTimeout(() => setSuccess(''), 4000);
    } else {
      setError('A varinha não encontrou nenhuma palavra-chave na sua descrição. Selecione manualmente.');
      setTimeout(() => setError(''), 4000);
    }
  };

  const resetForm2 = () => {
    setEditingAllergenId(null); setDishCategory('Pratos Principais'); setDishName(''); setDishIngredients(''); setSelectedAllergens([]);
  };

  const handleSubmit2 = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setSuccess('');
    if (!dishName) { setError('O Nome do Prato é obrigatório.'); return; }
    setIsSubmitting(true);
    try {
      const payload = { companyId, category: dishCategory, dishName, ingredients: dishIngredients, allergens: selectedAllergens };
      if (editingAllergenId) { await updateDoc(doc(db, 'allergen_sheets', editingAllergenId), payload); setSuccess('Prato atualizado com sucesso!'); } 
      else { await addDoc(collection(db, 'allergen_sheets'), payload); setSuccess('Prato adicionado à Ementa!'); }
      resetForm2(); setTimeout(() => setSuccess(''), 3000);
    } catch (err) { setError('Erro ao guardar.'); } finally { setIsSubmitting(false); }
  };

  const confirmDeleteAllergen = async () => {
    if (!allergenToDelete) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, 'allergen_sheets', allergenToDelete.id));
      setAllergenToDelete(null);
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeleting(false);
    }
  };

  const exportAllergensPDF = async () => {
    setIsExportingPDF(true); setError('');
    try {
      if (allergenRecords.length === 0) { setError('A sua ementa ainda não tem pratos registados.'); return; }
      await generateAllergensReport(allergenRecords);
    } catch (err) {
      console.error(err); setError('Erro a gerar o PDF.');
    } finally {
      setIsExportingPDF(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto pb-12 relative">
      
      {/* MODAL APAGAR ALERGÉNIO */}
      {allergenToDelete && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-8 text-center border border-slate-100 relative overflow-hidden">
            <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner relative z-10"><Trash2 size={40} /></div>
            <h3 className="text-2xl font-black text-slate-900 mb-3 relative z-10">Apagar Prato?</h3>
            <p className="text-slate-500 mb-8 font-medium relative z-10">Tem a certeza que quer remover <strong>{allergenToDelete.dishName}</strong> da sua Ementa Oficial?</p>
            <div className="flex gap-3 relative z-10">
              <button onClick={() => setAllergenToDelete(null)} disabled={isDeleting} className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors disabled:opacity-50">Cancelar</button>
              <button onClick={confirmDeleteAllergen} disabled={isDeleting} className="flex-1 py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors shadow-lg shadow-red-600/30 flex justify-center items-center gap-2 disabled:opacity-50">
                {isDeleting ? <Loader2 size={18} className="animate-spin"/> : 'Sim, Apagar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL APAGAR FORNECEDOR */}
      {docToDelete && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-8 text-center border border-slate-100 relative overflow-hidden">
            <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner relative z-10"><Trash2 size={40} /></div>
            <h3 className="text-2xl font-black text-slate-900 mb-3 relative z-10">Apagar Documento?</h3>
            <p className="text-slate-500 mb-8 font-medium relative z-10">Tem a certeza que quer apagar permanentemente o ficheiro <strong>{docToDelete.product}</strong>?</p>
            <div className="flex gap-3 relative z-10">
              <button onClick={() => setDocToDelete(null)} disabled={isDeleting} className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors disabled:opacity-50">Cancelar</button>
              <button onClick={confirmDeleteDoc} disabled={isDeleting} className="flex-1 py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors shadow-lg shadow-red-600/30 flex justify-center items-center gap-2 disabled:opacity-50">
                {isDeleting ? <Loader2 size={18} className="animate-spin"/> : 'Sim, Apagar'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-8">
        <h1 className="text-3xl font-black text-slate-900 flex items-center gap-3 tracking-tight"><FileText className="text-slate-700" size={36}/> Fichas Técnicas</h1>
        <p className="text-slate-500 mt-2 text-lg font-medium">Faça a gestão da sua Declaração de Alergénios ou anexe Documentos de Fornecedores.</p>
      </div>

      <div className="flex p-1.5 bg-slate-200/50 rounded-2xl mb-10 border border-slate-200 shadow-inner">
        <button onClick={() => setActiveTab('allergens')} className={`flex-1 flex justify-center items-center gap-2 py-3.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'allergens' ? 'bg-white text-red-600 shadow-md border border-slate-100 transform scale-[1.01]' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}>
          <FileWarning size={18} /> Ementa de Alergénios (Cliente)
        </button>
        <button onClick={() => setActiveTab('suppliers')} className={`flex-1 flex justify-center items-center gap-2 py-3.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'suppliers' ? 'bg-white text-cyan-600 shadow-md border border-slate-100 transform scale-[1.01]' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}>
          <FileText size={18} /> Arquivo de Fornecedores (Interno)
        </button>
      </div>

      {error && <div className="mb-6 p-5 bg-red-50 border border-red-100 text-red-700 rounded-2xl flex items-center gap-3 text-sm shadow-sm"><AlertCircle size={24} className="shrink-0"/><p className="font-bold">{error}</p></div>}
      {success && <div className="mb-6 p-5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-2xl flex items-center gap-3 text-sm shadow-sm"><CheckCircle2 size={24} className="shrink-0"/><p className="font-bold">{success}</p></div>}

      {/* ABA 2: ALERGÉNIOS */}
      {activeTab === 'allergens' && (
        <div className="animate-in fade-in slide-in-from-bottom-4">
          
          <div className="bg-gradient-to-r from-red-50 to-orange-50 border border-red-100 p-6 rounded-[2rem] mb-10 shadow-sm flex flex-col md:flex-row items-center gap-6">
            <div className="bg-white p-4 rounded-2xl text-red-500 shadow-sm shrink-0">
              <Info size={36} />
            </div>
            <div className="flex-1">
              <h3 className="text-red-900 font-black text-xl mb-1 tracking-tight">Cumpra a Lei (Reg. UE 1169/2011)</h3>
              <p className="text-slate-600 text-sm font-medium">É obrigatório informar os clientes sobre as 14 substâncias alérgicas. <strong>Dica Mágica 🪄:</strong> Escreva os ingredientes e clique na varinha para o sistema detetar os alergénios por si! Depois é só Descarregar o PDF Oficial.</p>
            </div>
            <div className="shrink-0 w-full md:w-auto">
              <button onClick={exportAllergensPDF} disabled={isExportingPDF} className="w-full md:w-auto bg-red-600 hover:bg-red-700 text-white font-black py-4 px-8 rounded-xl flex justify-center items-center gap-3 transition-all shadow-[0_0_20px_rgba(220,38,38,0.4)] disabled:opacity-50 transform hover:-translate-y-1">
                {isExportingPDF ? <Loader2 size={20} className="animate-spin"/> : <FileDown size={20}/>} 
                {isExportingPDF ? 'A Gerar Documento...' : 'Descarregar PDF Oficial'}
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit2} className={`bg-white rounded-[2rem] shadow-lg border border-slate-100 overflow-hidden mb-10 transition-all duration-300 ${editingAllergenId ? 'ring-4 ring-red-500/20' : ''}`}>
            <div className="p-6 sm:p-8 bg-gradient-to-r from-red-600 to-orange-500 flex justify-between items-center">
              <h2 className="text-xl font-bold text-white flex items-center gap-3">
                <UtensilsCrossed size={24} /> {editingAllergenId ? 'Editar Prato da Ementa' : 'Adicionar Novo Prato à Ementa'}
              </h2>
              {editingAllergenId && (
                <button type="button" onClick={resetForm2} className="text-sm font-bold text-red-900 hover:text-white flex items-center gap-1 bg-white/90 hover:bg-red-800 px-3 py-1.5 rounded-lg shadow-sm transition-colors">
                  <X size={16} /> Cancelar Edição
                </button>
              )}
            </div>

            <div className="p-6 sm:p-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Categoria *</label>
                  <select className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none font-bold text-slate-800 bg-white shadow-sm" value={dishCategory} onChange={e => setDishCategory(e.target.value)}>
                    <option>Entradas / Couvert</option>
                    <option>Pratos Principais</option>
                    <option>Acompanhamentos</option>
                    <option>Sobremesas</option>
                    <option>Bebidas</option>
                    <option>Outros</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Nome do Prato / Produto *</label>
                  <input type="text" placeholder="Ex: Bife à Junior ou Bolo de Bolacha" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none font-bold text-slate-800 bg-slate-50 shadow-inner" value={dishName} onChange={e => setDishName(e.target.value)} />
                </div>
              </div>

              <div className="mb-8">
                <label className="block text-sm font-bold text-slate-700 mb-2">Breve Descrição / Ingredientes Base</label>
                <textarea placeholder="Ex: Bife de Vitela, bacon grelhado, arroz, batata frita, abacaxi grelhado e ovo estrelado" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none font-medium text-slate-700 bg-slate-50 min-h-[100px] resize-y shadow-inner" value={dishIngredients} onChange={e => setDishIngredients(e.target.value)}></textarea>
              </div>

              <div className="mb-8 p-6 sm:p-8 bg-red-50/50 rounded-3xl border border-red-100 relative overflow-hidden">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
                  <h3 className="text-sm font-black text-red-900 uppercase tracking-widest">Selecione os Alergénios Presentes:</h3>
                  <button type="button" onClick={autoDetectAllergens} className="flex items-center justify-center w-full sm:w-auto gap-2 bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-500 hover:to-orange-600 text-white px-5 py-3 rounded-xl font-bold text-sm shadow-md transition-all transform hover:scale-105 active:scale-95 border border-amber-300">
                    <Wand2 size={18} className="animate-pulse" /> Detetar Automaticamente
                  </button>
                </div>
                
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3 relative z-10">
                  {ALLERGENS_LIST.map(al => (
                    <button 
                      key={al.id} 
                      type="button" 
                      onClick={() => toggleAllergen(al.id)}
                      className={`p-3 rounded-xl text-xs font-bold transition-all border flex flex-col items-center justify-center gap-2 h-24 ${selectedAllergens.includes(al.id) ? 'bg-red-500 text-white border-red-600 shadow-md transform scale-105' : 'bg-white text-slate-600 border-slate-200 hover:border-red-300 hover:bg-red-50'}`}
                    >
                      <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm ${selectedAllergens.includes(al.id) ? 'bg-white/20' : 'bg-slate-100 text-slate-400'}`}>{al.id}</span>
                      <span className="text-center leading-tight">{al.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-6 border-t border-slate-100">
                {editingAllergenId && <button type="button" onClick={resetForm2} className="px-8 py-4 bg-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-300 transition-colors">Cancelar</button>}
                <button type="submit" disabled={isSubmitting} className="px-10 py-4 w-full sm:w-auto bg-red-600 text-white font-black rounded-xl hover:bg-red-700 transition-all flex items-center justify-center gap-3 disabled:opacity-50 shadow-[0_0_20px_rgba(220,38,38,0.4)] transform hover:-translate-y-1">
                  {isSubmitting ? <Loader2 size={24} className="animate-spin" /> : <Save size={24} />} Guardar na Ementa
                </button>
              </div>
            </div>
          </form>

          <div className="bg-white rounded-[2rem] shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-6 sm:p-8 bg-slate-50 border-b border-slate-100">
              <h2 className="text-xl font-black text-slate-800">A sua Ementa Oficial</h2>
            </div>
            <div className="p-6 sm:p-8">
              {isAllergensLoading ? (
                <div className="text-center p-8 text-slate-500"><Loader2 className="animate-spin mx-auto" size={40}/></div>
              ) : allergenRecords.length === 0 ? (
                <div className="text-center p-12 border-2 border-dashed border-slate-200 rounded-2xl text-slate-500 font-medium">Ainda não adicionou pratos à sua Ementa.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {allergenRecords.map(rec => (
                    <div key={rec.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all relative group hover:border-red-300">
                      <div className="absolute top-4 right-4 flex opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity bg-white/90 p-1 rounded-xl backdrop-blur-sm gap-1 border border-slate-100">
                        <button onClick={() => {setEditingAllergenId(rec.id); setDishCategory(rec.category); setDishName(rec.dishName); setDishIngredients(rec.ingredients); setSelectedAllergens(rec.allergens); window.scrollTo({top:0, behavior:'smooth'});}} className="p-2 text-slate-400 hover:text-red-600 bg-slate-50 hover:bg-red-50 rounded-lg transition-colors"><Edit2 size={16}/></button>
                        <button onClick={() => setAllergenToDelete(rec)} className="p-2 text-slate-400 hover:text-red-600 bg-slate-50 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={16}/></button>
                      </div>
                      <span className="text-xs font-black text-red-700 bg-red-50 border border-red-100 px-3 py-1.5 rounded-lg mb-3 inline-block uppercase tracking-widest">{rec.category}</span>
                      <h3 className="font-black text-slate-900 text-xl mb-2 pr-16 leading-tight group-hover:text-red-600 transition-colors">{rec.dishName}</h3>
                      <p className="text-sm text-slate-500 mb-5 min-h-[40px] font-medium">{rec.ingredients || 'Sem descrição.'}</p>
                      
                      <div className="pt-4 border-t border-slate-100">
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Alergénios Identificados:</p>
                        {rec.allergens && rec.allergens.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {rec.allergens.sort((a,b)=>a-b).map(aId => {
                              const lbl = ALLERGENS_LIST.find(l => l.id === aId)?.label;
                              return <span key={aId} className="bg-slate-100 text-slate-700 text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-200">{aId} - {lbl}</span>
                            })}
                          </div>
                        ) : <p className="text-xs text-emerald-600 font-bold bg-emerald-50 border border-emerald-100 w-max px-3 py-1.5 rounded-lg">✓ Livre de Alergénios</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}


      {/* ABA 1: FORNECEDORES */}
      {activeTab === 'suppliers' && (
        <div className="animate-in fade-in slide-in-from-bottom-4">
          <form onSubmit={handleSubmit1} className={`space-y-6 mb-10 transition-all duration-300 ${editingId ? 'ring-4 ring-cyan-500/20 rounded-[2rem]' : ''}`}>
            <div className="bg-white rounded-[2rem] shadow-lg border border-slate-100 overflow-hidden">
              
              <div className="p-6 sm:p-8 bg-gradient-to-r from-cyan-600 to-blue-500 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h2 className="text-xl font-bold text-white flex items-center gap-3">
                    <FileText size={24} /> 
                    {editingId ? 'A Editar Documento' : 'Dados do Produto / Lote de Fichas'}
                  </h2>
                  <p className="text-cyan-100 text-sm mt-2 font-medium flex items-center gap-1.5">
                    <ShieldCheck size={14}/> Arquivo de Fichas Técnicas e de Segurança (FDS) ao abrigo do Anexo II do Reg. (CE) 852/2004.
                  </p>
                </div>
                {editingId && (
                  <button type="button" onClick={resetForm1} className="text-sm font-bold text-cyan-900 hover:text-white flex items-center gap-1 bg-white/90 hover:bg-cyan-800 px-3 py-1.5 rounded-lg shadow-sm transition-colors">
                    <X size={16} /> Cancelar Edição
                  </button>
                )}
              </div>
              
              <div className="p-6 sm:p-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Nome do Documento / Produto *</label>
                    <input type="text" placeholder="Ex: Lixívia Xpto ou Fichas Diversey 2026" className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-cyan-500 outline-none font-bold text-slate-800 bg-slate-50 shadow-inner" value={product} onChange={(e) => setProduct(e.target.value)} />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
                      <Building size={16} className="text-slate-400" /> Fornecedor / Marca *
                    </label>
                    <input type="text" placeholder="Ex: Makro, Diversey, etc." className="w-full p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-cyan-500 outline-none font-bold text-slate-800 bg-slate-50 shadow-inner" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
                  </div>
                </div>

                <div className="mb-6">
                  <label className="block text-sm font-bold text-slate-700 mb-2">Data de Inserção / Atualização</label>
                  <input type="date" className="w-full md:w-1/2 p-4 border border-slate-200 rounded-xl focus:ring-2 focus:ring-cyan-500 outline-none font-bold text-slate-700 bg-white shadow-sm" value={date} onChange={(e) => setDate(e.target.value)} />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8 pt-6 border-t border-slate-100">
                  <div className="p-6 border-2 border-dashed border-cyan-200 rounded-2xl bg-cyan-50/50 flex flex-col justify-center transition-colors hover:border-cyan-400 group">
                    <label className="block text-sm font-bold text-cyan-900 mb-4 flex items-center gap-2">
                      <Upload className="text-cyan-600" /> Ficheiros Leves (&lt; 800KB)
                    </label>
                    
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      <label className="cursor-pointer bg-cyan-600 hover:bg-cyan-700 text-white px-5 py-3.5 rounded-xl text-sm font-bold transition-all shadow-md flex items-center gap-2 transform group-hover:-translate-y-0.5">
                        <Upload size={18} /> {fileData ? 'Substituir' : 'Escolher Ficheiro'}
                        <input type="file" accept="image/*,application/pdf,.zip,application/zip" className="hidden" onChange={handleFileUpload} ref={fileInputRef} />
                      </label>
                      
                      {fileData && (
                        <div className="flex items-center gap-2 bg-white px-4 py-3 rounded-xl border border-cyan-100 shadow-sm">
                          {fileType === 'image' ? <ImageIcon size={20} className="text-emerald-600"/> : fileType === 'zip' ? <FileArchive size={20} className="text-amber-600"/> : <FileText size={20} className="text-red-600"/>}
                          <span className="text-xs text-emerald-600 font-bold whitespace-nowrap">Anexado!</span>
                          <button type="button" onClick={() => {setFileData(null); setFileToUpload(null); setFileType(null); if(fileInputRef.current) fileInputRef.current.value = '';}} className="p-1.5 bg-red-50 text-red-400 hover:text-red-600 hover:bg-red-100 rounded-lg transition-colors ml-1"><X size={16}/></button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-6 border-2 border-slate-200 rounded-2xl bg-slate-50 flex flex-col justify-center">
                    <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
                      <LinkIcon size={18} className="text-blue-500" /> Ficheiros Pesados (&gt; 800KB)
                    </label>
                    <p className="text-xs text-slate-500 mb-4 font-medium">Cole aqui o link do seu Google Drive, OneDrive ou Dropbox.</p>
                    <input type="url" placeholder="Ex: https://drive.google.com/file/d/12345..." className="w-full p-3.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm shadow-inner" value={externalLink} onChange={(e) => setExternalLink(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="p-6 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
                {editingId && <button type="button" onClick={resetForm1} className="px-8 py-3.5 bg-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-300 transition-colors">Cancelar</button>}
                <button type="submit" disabled={isSubmitting} className="px-10 py-3.5 w-full sm:w-auto bg-cyan-600 text-white font-black rounded-xl hover:bg-cyan-700 transition-all flex items-center justify-center gap-3 disabled:opacity-50 shadow-[0_0_20px_rgba(8,145,178,0.4)] transform hover:-translate-y-1">
                  {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />} 
                  {editingId ? 'Guardar Alterações' : 'Guardar Ficha Técnica'}
                </button>
              </div>
            </div>
          </form>

          <div className="bg-white rounded-[2rem] shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-6 sm:p-8 bg-slate-50 border-b border-slate-100">
              <h2 className="text-xl font-black text-slate-800 flex items-center gap-3"><FileText className="text-slate-400" size={24}/> Arquivo de Fornecedores</h2>
            </div>
            <div className="p-6 sm:p-8">
              {isLoading ? (
                <div className="text-center p-8 text-slate-500 flex justify-center"><Loader2 className="animate-spin" size={40}/></div>
              ) : records.length === 0 ? (
                <div className="text-center p-12 border-2 border-dashed border-slate-200 rounded-2xl text-slate-500 font-medium">Ainda não tem documentos guardados.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {records.map(rec => (
                    <div key={rec.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col group hover:border-cyan-300">
                      <div className="flex justify-between items-start mb-3">
                        <span className="text-xs text-slate-400 font-bold uppercase tracking-widest">A: {new Date(rec.date).toLocaleDateString('pt-PT')}</span>
                        <div className="flex items-center gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => {setEditingId(rec.id); setDate(rec.date); setProduct(rec.product); setSupplier(rec.supplier); setFileData(rec.fileData); setFileType(rec.fileType); setExternalLink(rec.externalLink || ''); window.scrollTo({ top: 0, behavior: 'smooth' });}} className="p-2 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-colors" title="Editar"><Edit2 size={16}/></button>
                          <button onClick={() => setDocToDelete(rec)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Apagar"><Trash2 size={16}/></button>
                        </div>
                      </div>
                      
                      <h3 className="font-black text-slate-800 text-lg leading-tight mb-2 group-hover:text-cyan-700 transition-colors">{rec.product}</h3>
                      <p className="text-sm font-bold text-cyan-700 flex items-center gap-1.5 mb-5 bg-cyan-50 w-max px-3 py-1.5 rounded-lg"><Building size={14}/> {rec.supplier}</p>
                      
                      <div className="mt-auto space-y-2 pt-4 border-t border-slate-100">
                        {rec.fileData && (
                          rec.fileType === 'pdf' || rec.fileType === 'zip' ? (
                            <button onClick={() => {
                              if (rec.fileData!.startsWith('data:')) {
                                const link = document.createElement("a"); link.href = rec.fileData!; link.download = `Doc_${rec.product}.${rec.fileType}`; link.click();
                              } else {
                                window.open(rec.fileData!, '_blank');
                              }
                            }} className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold border transition-all hover:shadow-sm ${rec.fileType === 'zip' ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200' : 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200'}`}>
                              {rec.fileType === 'zip' ? <FileArchive size={18} /> : <FileDown size={18} />} Descarregar {rec.fileType === 'zip' ? 'ZIP' : 'PDF'}
                            </button>
                          ) : (
                            <button onClick={() => setSelectedImage(rec.fileData)} className="w-full flex items-center justify-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-700 py-3 rounded-xl text-sm font-bold border border-slate-200 transition-all hover:shadow-sm">
                              <ImageIcon size={18} /> Ver Fotografia
                            </button>
                          )
                        )}
                        {rec.externalLink && (
                          <a href={rec.externalLink} target="_blank" rel="noopener noreferrer" className="w-full flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-700 py-3 rounded-xl text-sm font-bold border border-blue-200 transition-all hover:shadow-sm">
                            <ExternalLink size={18} /> Abrir Nuvem
                          </a>
                        )}
                        {!rec.fileData && !rec.externalLink && (
                          <div className="w-full text-center py-3 text-sm font-medium text-slate-400 bg-slate-50 rounded-xl border border-slate-100 border-dashed">Sem anexo</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE IMAGEM */}
      {selectedImage && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setSelectedImage(null)}>
          <div className="relative max-w-4xl w-full">
            <button className="absolute -top-12 right-0 text-white hover:text-red-400 p-2 transition-colors"><X size={32} /></button>
            <img src={selectedImage} alt="Ficha Técnica" className="w-full h-auto max-h-[85vh] object-contain rounded-2xl shadow-2xl" />
          </div>
        </div>
      )}

    </div>
  );
}
