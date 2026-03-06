import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * Export a list of leads to PDF
 * @param {Array} leads - The list of lead objects
 * @param {string} title - The title of the PDF
 * @param {string} filename - The name of the file to save
 */
export const exportToPDF = (leads, title, filename) => {
    const doc = new jsPDF();

    // Add Title
    doc.setFontSize(18);
    doc.text(title, 14, 22);
    doc.setFontSize(11);
    doc.setTextColor(100);

    // Add Date
    const dateStr = new Date().toLocaleString();
    doc.text(`Generated on: ${dateStr}`, 14, 30);

    // Prepare table data
    const tableColumn = ["S.No", "Name", "Phone", "Email", "Status", "Sessions"];
    const tableRows = [];

    leads.forEach((lead, index) => {
        const leadData = [
            index + 1,
            lead.name || lead.lead_name || 'N/A',
            lead.phone || 'N/A',
            lead.email || 'N/A',
            lead.status || lead.lead_status || lead.status_after || 'N/A',
            lead.session_count || 0
        ];
        tableRows.push(leadData);
    });

    // Generate table
    autoTable(doc, {
        startY: 35,
        head: [tableColumn],
        body: tableRows,
        theme: 'striped',
        headStyles: { fillColor: [6, 182, 212] }, // var(--color-primary-light) approx
    });

    // Save PDF
    doc.save(`${filename}.pdf`);
};

/**
 * Export lead history to PDF
 * @param {Object} lead - The lead object
 * @param {Array} history - The history/call logs
 * @param {Array} assignments - The assignment records
 */
export const exportHistoryToPDF = (lead, history, assignments) => {
    const doc = new jsPDF();
    const leadName = lead.name || 'Lead';

    doc.setFontSize(18);
    doc.text(`History: ${leadName}`, 14, 22);

    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 30);

    // Combined and sorted history
    const combined = [
        ...history.map(h => ({ ...h, type: 'call', timestamp: new Date(h.created_at) })),
        ...assignments.map(a => ({ ...a, type: 'assignment', timestamp: new Date(a.assigned_at) }))
    ].sort((a, b) => b.timestamp - a.timestamp);

    const tableColumn = ["S.No", "Date/Time", "User", "Event / Status", "Notes"];
    const tableRows = [];

    combined.forEach((item, index) => {
        const eventText = item.type === 'call'
            ? `${item.status_before} -> ${item.status_after}`
            : `Assigned to ${item.user_name} by ${item.assigned_by_name || 'System'}`;

        const rowData = [
            index + 1,
            item.timestamp.toLocaleString(),
            item.user_name || `User ID: ${item.user_id}`,
            eventText,
            item.notes || '-'
        ];
        tableRows.push(rowData);
    });

    autoTable(doc, {
        startY: 35,
        head: [tableColumn],
        body: tableRows,
        theme: 'grid',
        headStyles: { fillColor: [6, 182, 212] },
        columnStyles: {
            0: { cellWidth: 15 }, // S.No
            4: { cellWidth: 50 }  // Notes column width
        }
    });

    doc.save(`history_${leadName.replace(/\s+/g, '_')}_${Date.now()}.pdf`);
};
