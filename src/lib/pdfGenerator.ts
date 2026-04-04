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
  temperatureLogs.forEach(log => {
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
    const tableRows = logs.map(log => [
      format(new Date(log.date), 'dd/MM/yyyy HH:mm'),
      `${log.temperature} ºC`,
      log.status === 'ok' ? 'Conforme' : 'Não Conforme',
      log.correctiveAction || '-',
      log.staffName || 'Não registado'
    ]);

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
  const tableRows = logs.map(log => [
    format(new Date(log.date), 'dd/MM/yyyy HH:mm'),
    `${log.temperature} ºC`,
    log.status === 'ok' ? 'Conforme' : 'Não Conforme',
    log.correctiveAction || '-',
    log.staffName || 'Não registado'
  ]);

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