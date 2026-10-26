import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';

// ------------------------------------------------------------------
// FUNÇÃO INTELIGENTE: DESCOBRE O NOME DO RESTAURANTE (SaaS)
// ------------------------------------------------------------------
const getCompanyName = async (logs: any[]) => {
  let companyName = "Restaurante O Júnior"; // O seu por defeito!
  
  if (logs.length > 0 && logs[0].companyId && logs[0].companyId !== 'master_junior') {
    try {
      const companyDoc = await getDoc(doc(db, 'companies', logs[0].companyId));
      if (companyDoc.exists() && companyDoc.data().companyName) {
        companyName = companyDoc.data().companyName;
      }
    } catch (error) {
      console.error("Erro ao buscar o nome da empresa", error);
    }
  }
  return companyName;
};

// ------------------------------------------------------------------
// OPÇÃO 1: UM ÚNICO PDF COM TODOS OS EQUIPAMENTOS (TEMPERATURAS)
// ------------------------------------------------------------------
export const generateHACCPReportCombined = async (month: Date, temperatureLogs: any[]) => {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const companyName = await getCompanyName(temperatureLogs);
  const doc = new jsPDF();
  
  doc.setFontSize(18);
  doc.text('Relatório HACCP - Controlo de Temperaturas', 14, 22);
  doc.setFontSize(11);
  doc.text(`Mês/Ano: ${format(month, 'MMMM yyyy', { locale: pt }).toUpperCase()}`, 14, 30);
  doc.text(`Estabelecimento: ${companyName}`, 14, 36);

  const groupedLogs: { [key: string]: any[] } = {};
  
  // BLOQUEIO DE SEGURANÇA: Ignorar qualquer registo antigo que seja uma "Fritadeira"
  const validLogs = temperatureLogs.filter(log => !log.equipment.toLowerCase().includes('fritadeira'));

  validLogs.forEach(log => {
    if (!groupedLogs[log.equipment]) groupedLogs[log.equipment] = [];
    groupedLogs[log.equipment].push(log);
  });

  let currentY = 45;

  Object.keys(groupedLogs).sort().forEach((equipmentName) => {
    const logs = groupedLogs[equipmentName];

    if (currentY > 250) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text(`Equipamento: ${equipmentName}`, 14, currentY);
    currentY += 5;

    const tableColumn = ["Data/Hora", "Temp. (ºC)", "Estado", "Ação Corretiva", "Funcionário"];
    const tableRows = logs.map(log => {
      const isClosed = log.isClosedDay || (typeof log.correctiveAction === 'string' && log.correctiveAction.startsWith('ENCERRADO'));
      return [
        format(new Date(log.date), 'dd/MM/yyyy HH:mm'),
        isClosed ? '--- (Encerrado)' : `${log.temperature} ºC`,
        isClosed ? 'Encerrado' : (log.status === 'ok' ? 'Conforme' : 'Não Conforme'),
        log.correctiveAction || '-',
        log.staffName || 'Não registado'
      ];
    });

    autoTable(doc, {
      startY: currentY,
      head: [tableColumn],
      body: tableRows,
      theme: 'grid',
      headStyles: { fillColor: [41, 128, 185] },
      styles: { fontSize: 9 },
      alternateRowStyles: { fillColor: [245, 245, 245] }
    });

    currentY = (doc as any).lastAutoTable.finalY + 15;
  });

  if (currentY > 260) {
    doc.addPage();
    currentY = 20;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text('Verificado por (Gerente): ___________________________', 14, currentY + 10);
  doc.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, currentY + 18);

  doc.save(`HACCP_Completo_Temperaturas_${format(month, 'MM_yyyy')}.pdf`);
};

// ------------------------------------------------------------------
// OPÇÃO 2: PDF DE APENAS UM EQUIPAMENTO ESPECÍFICO (TEMPERATURAS)
// ------------------------------------------------------------------
export const generateHACCPReportSingleEquipment = async (month: Date, temperatureLogs: any[], equipmentName: string) => {
  // BLOQUEIO DE SEGURANÇA: Se o equipamento pedido for uma Fritadeira, cancela a geração
  if (equipmentName.toLowerCase().includes('fritadeira')) return;

  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const logs = temperatureLogs.filter(log => log.equipment === equipmentName);
  if (logs.length === 0) return;

  const companyName = await getCompanyName(logs);
  const doc = new jsPDF();
  
  doc.setFontSize(18);
  doc.text('Relatório HACCP - Controlo de Temperaturas', 14, 22);
  doc.setFontSize(11);
  doc.text(`Mês/Ano: ${format(month, 'MMMM yyyy', { locale: pt }).toUpperCase()}`, 14, 30);
  doc.text(`Estabelecimento: ${companyName}`, 14, 36);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text(`Equipamento: ${equipmentName}`, 14, 45);

  const tableColumn = ["Data/Hora", "Temp. (ºC)", "Estado", "Ação Corretiva", "Funcionário"];
  const tableRows = logs.map(log => {
    const isClosed = log.isClosedDay || (typeof log.correctiveAction === 'string' && log.correctiveAction.startsWith('ENCERRADO'));
    return [
      format(new Date(log.date), 'dd/MM/yyyy HH:mm'),
      isClosed ? '--- (Encerrado)' : `${log.temperature} ºC`,
      isClosed ? 'Encerrado' : (log.status === 'ok' ? 'Conforme' : 'Não Conforme'),
      log.correctiveAction || '-',
      log.staffName || 'Não registado'
    ];
  });

  autoTable(doc, {
    startY: 50,
    head: [tableColumn],
    body: tableRows,
    theme: 'grid',
    headStyles: { fillColor: [41, 128, 185] },
    styles: { fontSize: 9 },
    alternateRowStyles: { fillColor: [245, 245, 245] }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 15;
  if (finalY > 260) {
    doc.addPage();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text('Verificado por (Gerente): ___________________________', 14, 30);
    doc.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, 38);
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text('Verificado por (Gerente): ___________________________', 14, finalY);
    doc.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, finalY + 8);
  }

  const safeName = equipmentName.replace(/[^a-zA-Z0-9 -]/g, '').trim();
  doc.save(`HACCP_${safeName}_${format(month, 'MM_yyyy')}.pdf`);
};

// ------------------------------------------------------------------
// OPÇÃO 3: PDF DE ÓLEOS
// ------------------------------------------------------------------
export const generateHACCPReportOils = async (month: Date, oilLogs: any[]) => {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const companyName = await getCompanyName(oilLogs);
  const doc = new jsPDF();
  
  doc.setFontSize(18);
  doc.text('Relatório HACCP - Controlo de Óleos de Fritura', 14, 22);
  doc.setFontSize(11);
  doc.text(`Mês/Ano: ${format(month, 'MMMM yyyy', { locale: pt }).toUpperCase()}`, 14, 30);
  doc.text(`Estabelecimento: ${companyName}`, 14, 36);

  const tableColumn = ["Data/Hora", "Fritadeira", "Avaliação Visual", "% Polares", "Ação Tomada", "Funcionário"];
  const tableRows = oilLogs.map(log => [
    format(new Date(log.date), 'dd/MM/yyyy HH:mm'),
    log.equipment,
    log.evaluation,
    log.polarCompounds ? `${log.polarCompounds}%` : '-',
    log.action,
    log.staffName || 'Não registado'
  ]);

  autoTable(doc, {
    startY: 45,
    head: [tableColumn],
    body: tableRows,
    theme: 'grid',
    headStyles: { fillColor: [245, 158, 11] },
    styles: { fontSize: 9 },
    alternateRowStyles: { fillColor: [254, 252, 232] }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 15;
  if (finalY > 260) {
    doc.addPage();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text('Verificado por (Gerente): ___________________________', 14, 30);
    doc.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, 38);
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text('Verificado por (Gerente): ___________________________', 14, finalY);
    doc.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, finalY + 8);
  }

  doc.save(`HACCP_Oleos_${format(month, 'MM_yyyy')}.pdf`);
};

// ------------------------------------------------------------------
// OPÇÃO 4: PDF DE RECEÇÃO DE MERCADORIAS
// ------------------------------------------------------------------
export const generateHACCPReportGoods = async (month: Date, goodsLogs: any[]) => {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const companyName = await getCompanyName(goodsLogs);
  const doc = new jsPDF('landscape'); 
  
  doc.setFontSize(18);
  doc.text('Relatório HACCP - Receção de Mercadorias', 14, 22);
  doc.setFontSize(11);
  doc.text(`Mês/Ano: ${format(month, 'MMMM yyyy', { locale: pt }).toUpperCase()}`, 14, 30);
  doc.text(`Estabelecimento: ${companyName}`, 14, 36);

  const tableColumn = ["Data/Hora", "Fornecedor", "Produto", "Lote/Validade", "Temp.", "Estado", "Ação Corretiva", "Funcionário"];
  const tableRows = goodsLogs.map(log => [
    format(new Date(log.date), 'dd/MM/yyyy HH:mm'),
    log.supplier,
    log.product,
    log.batch || '-',
    log.temperature ? `${log.temperature} ºC` : '-',
    log.status,
    log.correctiveAction || '-',
    log.staffName || 'Não registado'
  ]);

  autoTable(doc, {
    startY: 45,
    head: [tableColumn],
    body: tableRows,
    theme: 'grid',
    headStyles: { fillColor: [16, 185, 129] },
    styles: { fontSize: 8 },
    alternateRowStyles: { fillColor: [236, 253, 245] }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 15;
  if (finalY > 180) {
    doc.addPage();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text('Verificado por (Gerente): ___________________________', 14, 30);
    doc.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, 38);
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text('Verificado por (Gerente): ___________________________', 14, finalY);
    doc.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, finalY + 8);
  }

  doc.save(`HACCP_Mercadorias_${format(month, 'MM_yyyy')}.pdf`);
};

// ------------------------------------------------------------------
// OPÇÃO 5: PDF DE HIGIENIZAÇÃO
// ------------------------------------------------------------------
export const generateHACCPReportCleaning = async (month: Date, cleaningLogs: any[], reportName: string) => {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const companyName = await getCompanyName(cleaningLogs);
  const doc = new jsPDF('landscape'); 
  
  doc.setFontSize(18);
  doc.text('Relatório HACCP - Plano de Higienização', 14, 22);
  doc.setFontSize(11);
  doc.text(`Mês/Ano: ${format(month, 'MMMM yyyy', { locale: pt }).toUpperCase()}`, 14, 30);
  doc.text(`Estabelecimento: ${companyName}`, 14, 36);
  
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text(`Área Verificada: ${reportName}`, 14, 45);

  const tableColumn = ["Data", "Hora", "Área", "Tarefas Realizadas / Verificadas", "Funcionário"];
  const tableRows = cleaningLogs.map(log => [
    format(new Date(log.date), 'dd/MM/yyyy'),
    format(new Date(log.date), 'HH:mm'),
    log.area,
    (log.tasks || []).join(', '), 
    log.staffName || 'Não registado'
  ]);

  autoTable(doc, {
    startY: 50,
    head: [tableColumn],
    body: tableRows,
    theme: 'grid',
    headStyles: { fillColor: [147, 51, 234] }, 
    styles: { fontSize: 9 },
    alternateRowStyles: { fillColor: [250, 245, 255] }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 15;
  if (finalY > 180) {
    doc.addPage();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text('Verificado por (Gerente): ___________________________', 14, 30);
    doc.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, 38);
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text('Verificado por (Gerente): ___________________________', 14, finalY);
    doc.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, finalY + 8);
  }

  const safeName = reportName.replace(/[^a-zA-Z0-9 -]/g, '').trim();
  doc.save(`HACCP_Limpeza_${safeName}_${format(month, 'MM_yyyy')}.pdf`);
};

// ------------------------------------------------------------------
// NOVA OPÇÃO 6: DECLARAÇÃO DE ALERGÉNIOS (SAAS)
// ------------------------------------------------------------------
export const generateAllergensReport = async (allergenItems: any[]) => {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const companyName = await getCompanyName(allergenItems);
  const doc = new jsPDF();

  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.text('Declaração de Alergénios', 14, 22);
  
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(`Estabelecimento: ${companyName}`, 14, 30);
  doc.text(`Data de atualização: ${format(new Date(), 'dd/MM/yyyy')}`, 14, 36);

  const tableColumn = ["Categoria", "Prato / Produto", "Descrição e Ingredientes", "Alergénios"];
  
  // Agrupar por categoria para ficar bonito
  const categoriesOrder = ['Entradas / Couvert', 'Pratos Principais', 'Acompanhamentos', 'Sobremesas', 'Bebidas', 'Outros'];
  
  allergenItems.sort((a, b) => {
    const catA = categoriesOrder.indexOf(a.category);
    const catB = categoriesOrder.indexOf(b.category);
    if (catA !== catB) return catA - catB;
    return a.dishName.localeCompare(b.dishName);
  });

  const tableRows = allergenItems.map(item => [
    item.category || '-',
    item.dishName || '-',
    item.ingredients || '-',
    (item.allergens || []).sort((a: number, b: number) => a - b).join(', ') || 'Nenhum'
  ]);

  autoTable(doc, {
    startY: 45,
    head: [tableColumn],
    body: tableRows,
    theme: 'grid',
    headStyles: { fillColor: [239, 68, 68] }, 
    styles: { fontSize: 9 },
    alternateRowStyles: { fillColor: [254, 242, 242] }
  });

  let finalY = (doc as any).lastAutoTable.finalY + 15;
  
  if (finalY > 220) { 
    doc.addPage(); 
    finalY = 20; 
  }
  
  // LEGENDA OBRIGATÓRIA DA LEI DA UE
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(239, 68, 68);
  doc.text('Legenda Oficial de Alergénios (Regulamento UE 1169/2011):', 14, finalY);
  
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  
  const legendLeft = [
    "1 - Cereais que contêm glúten", 
    "2 - Crustáceos e produtos à base de crustáceos", 
    "3 - Ovos e produtos à base de ovos", 
    "4 - Peixes e produtos à base de peixe", 
    "5 - Amendoins e produtos à base de amendoins", 
    "6 - Soja e produtos à base de soja", 
    "7 - Leite e produtos à base de leite (incluindo lactose)"
  ];
  
  const legendRight = [
    "8 - Frutos de casca rija (amêndoas, avelãs, nozes...)",
    "9 - Aipo e produtos à base de aipo", 
    "10 - Mostarda e produtos à base de mostarda", 
    "11 - Sementes de sésamo e produtos", 
    "12 - Dióxido de enxofre e sulfitos",
    "13 - Tremoço e produtos à base de tremoço", 
    "14 - Moluscos e produtos à base de moluscos"
  ];
  
  let legY = finalY + 8;
  for(let i=0; i<7; i++) {
     doc.text(legendLeft[i], 14, legY + (i*6));
     doc.text(legendRight[i], 110, legY + (i*6));
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.text('Aviso aos consumidores: Se for alérgico ou intolerante a alguma substância, informe os nossos colaboradores antes de efetuar o pedido.', 14, legY + 45);

  doc.save(`Ficha_Alergenios_${companyName.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`);
};

// ------------------------------------------------------------------
// OPÇÃO 7: PDF DO COFRE DE AUDITORIA (ASAE)
// ------------------------------------------------------------------
export const generateAuditReportPDF = async (auditLogs: any[], companyId?: string | null) => {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  let companyName = "Restaurante O Júnior";
  if (companyId && companyId !== 'master_junior') {
    try {
      const companyDoc = await getDoc(doc(db, 'companies', companyId));
      if (companyDoc.exists() && companyDoc.data().companyName) {
        companyName = companyDoc.data().companyName;
      }
    } catch (e) {
      console.error("Erro ao procurar nome da empresa para auditoria:", e);
    }
  } else if (auditLogs.length > 0) {
    companyName = await getCompanyName(auditLogs);
  }

  const docPdf = new jsPDF('landscape');

  docPdf.setFontSize(18);
  docPdf.setFont("helvetica", "bold");
  docPdf.text('Relatório Oficial de Auditoria e Rastreabilidade (ASAE)', 14, 22);

  docPdf.setFontSize(10);
  docPdf.setFont("helvetica", "normal");
  docPdf.text(`Estabelecimento: ${companyName}`, 14, 30);
  docPdf.text(`Data de Emissão: ${format(new Date(), 'dd/MM/yyyy HH:mm')}`, 14, 36);
  docPdf.text('Conformidade Legal: Art. 5º do Reg. (CE) 852/2004 e Reg. (CE) 178/2002 (Registo Imutável de Alterações)', 14, 42);

  const tableColumn = ["Data / Hora", "Módulo", "Ação", "Responsável", "Detalhes e Justificação"];
  const tableRows = auditLogs.map(log => [
    log.timestamp ? format(new Date(log.timestamp), 'dd/MM/yyyy HH:mm') : '-',
    log.module || '-',
    log.action || '-',
    log.userEmail || '-',
    log.details || '-'
  ]);

  autoTable(docPdf, {
    startY: 48,
    head: [tableColumn],
    body: tableRows,
    theme: 'grid',
    headStyles: { fillColor: [220, 38, 38] },
    styles: { fontSize: 8.5, cellPadding: 3 },
    alternateRowStyles: { fillColor: [254, 242, 242] }
  });

  const finalY = (docPdf as any).lastAutoTable.finalY + 15;
  if (finalY > 180) {
    docPdf.addPage();
    docPdf.setFont("helvetica", "normal");
    docPdf.setFontSize(11);
    docPdf.text('Verificado por (Gerente / Responsável HACCP): ___________________________', 14, 30);
    docPdf.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, 38);
  } else {
    docPdf.setFont("helvetica", "normal");
    docPdf.setFontSize(11);
    docPdf.text('Verificado por (Gerente / Responsável HACCP): ___________________________', 14, finalY);
    docPdf.text(`Data: ${format(new Date(), 'dd/MM/yyyy')}`, 14, finalY + 8);
  }

  docPdf.save(`Auditoria_ASAE_${format(new Date(), 'dd_MM_yyyy')}.pdf`);
};