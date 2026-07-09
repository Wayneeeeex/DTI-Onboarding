import prisma from '../utils/db.js';

export async function getOnboardingKit(req, res) {
  try {
    const userId = req.user.userId;
    const kitFiles = await prisma.onboardingKitFile.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ kitFiles });
  } catch (error) {
    console.error('getOnboardingKit error:', error);
    res.status(500).json({ error: 'Failed to fetch onboarding kit' });
  }
}

export async function getChecklistPdf(req, res) {
  try {
    // Stub for PDF generation
    res.json({ message: 'Checklist PDF generated successfully', pdfUrl: 'https://stub-pdf-url.com/checklist.pdf' });
  } catch (error) {
    console.error('getChecklistPdf error:', error);
    res.status(500).json({ error: 'Failed to generate checklist PDF' });
  }
}

export async function getCertificatePdf(req, res) {
  try {
    const userId = req.user.userId;
    const record = await prisma.onboardingRecord.findUnique({
      where: { userId }
    });

    if (!record?.completedAt) {
      return res.status(403).json({ error: 'Onboarding is not yet complete. Certificate locked.' });
    }

    // Stub for PDF generation
    res.json({ message: 'Certificate PDF generated successfully', pdfUrl: 'https://stub-pdf-url.com/certificate.pdf' });
  } catch (error) {
    console.error('getCertificatePdf error:', error);
    res.status(500).json({ error: 'Failed to generate certificate PDF' });
  }
}
