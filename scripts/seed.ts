import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import csv from 'csv-parser';
import { parse, isValid } from 'date-fns';
import { hashPassword } from '../lib/auth';

const prisma = new PrismaClient();

const readCSV = (fileName: string) => {
  return new Promise<any[]>((resolve, reject) => {
    const results: any[] = [];
    fs.createReadStream(path.join(process.cwd(), 'data', fileName))
      .pipe(csv())
      .on('data', (data) => results.push(data))
      .on('end', () => resolve(results))
      .on('error', reject);
  });
};

const parseRobustDate = (dateString: string) => {
  if (!dateString) return null;
  const formats = ['dd/MM/yyyy', 'yyyy-MM-dd', 'dd-MMM-yy', 'dd-MMM-yyyy', 'dd/MM/yy'];
  for (const fmt of formats) {
    const parsed = parse(dateString, fmt, new Date());
    if (isValid(parsed)) return parsed;
  }
  return null;
};

const normalizeTerritory = (town: string) => {
  const clean = (town || '').toLowerCase().trim();
  const map: Record<string, string> = {
    'madras': 'Chennai', 'chennai': 'Chennai',
    'cbe': 'Coimbatore', 'coimbatore': 'Coimbatore',
    'mdu': 'Madurai', 'madurai': 'Madurai',
    'tanjore': 'Thanjavur', 'thanjavur': 'Thanjavur',
    'nellai': 'Tirunelveli', 'tirunelveli': 'Tirunelveli',
    'trichy': 'Trichy', 'tiruchirappalli': 'Trichy',
    'dindigul': 'Dindigul', 'salem': 'Salem',
    'karur': 'Karur', 'tirupur': 'Tirupur', 'tiruppur': 'Tirupur',
    'vellore': 'Vellore', 'erode': 'Erode'
  };
  return map[clean] || town;
};

async function main() {
  console.log("Cleaning database...");
  await prisma.visitLog.deleteMany();
  await prisma.billingRecord.deleteMany();
  await prisma.outlet.deleteMany();
  await prisma.bDM.deleteMany();

  console.log("Loading CSV data...");
  const bdms = await readCSV('bdms.csv');
  const outlets = await readCSV('outlets.csv');
  const billings = await readCSV('billing-monthly.csv');
  const visits = await readCSV('visit-log.csv');

  console.log("Seeding BDMs...");
  const defaultBdmPassword = process.env.BDM_DEFAULT_PASSWORD || "beatsheet123";
  for (const b of bdms) {
    try {
      await prisma.bDM.create({
        data: {
          code: b['BDM Code'],
          name: b['Name'],
          territory: b['Territory'],
          phone: b['Phone'] || null,
          joined: parseRobustDate(b['Joined']),
          passwordHash: hashPassword(defaultBdmPassword),
        }
      });
    } catch (e) { }
  }

  const billingStats: Record<string, { totalVal: number, mayVal: number, junVal: number }> = {};
  for (const row of billings) {
    const code = row['Outlet Code'];
    if (!billingStats[code]) billingStats[code] = { totalVal: 0, mayVal: 0, junVal: 0 };
    const val = parseFloat(row['Value']) || 0;
    billingStats[code].totalVal += val;
    if (row['Month'] === '2026-05') billingStats[code].mayVal += val;
    if (row['Month'] === '2026-06') billingStats[code].junVal += val;
  }

  const visitStats: Record<string, any[]> = {};
  for (const v of visits) {
    const code = v['Outlet Code'];
    if (!visitStats[code]) visitStats[code] = [];
    visitStats[code].push(v);
  }

  const activeOutlets = outlets.filter(o => (o['Status'] || '').toLowerCase() === 'active');
  activeOutlets.sort((a, b) => (billingStats[b['Outlet Code']]?.totalVal || 0) - (billingStats[a['Outlet Code']]?.totalVal || 0));
  const top20Count = Math.floor(activeOutlets.length * 0.2);
  const vipCodes = new Set(activeOutlets.slice(0, top20Count).map(o => o['Outlet Code']));

  console.log("Seeding Outlets with Intelligence Flags...");
  for (const o of outlets) {
    try {
      const code = o['Outlet Code'];
      const stats = billingStats[code] || { totalVal: 0, mayVal: 0, junVal: 0 };
      const vLogs = visitStats[code] || [];

      vLogs.sort((a, b) => {
        const da = parseRobustDate(a['Visit Date'])?.getTime() || 0;
        const db = parseRobustDate(b['Visit Date'])?.getTime() || 0;
        return db - da;
      });

      const isVip = vipCodes.has(code);
      const dropRatio = stats.mayVal > 0 ? ((stats.mayVal - stats.junVal) / stats.mayVal) : 0;
      const billingDropAlert = dropRatio > 0.2;

      const creditStr = (o['Credit Days'] || '').toLowerCase();
      const hasCredit = creditStr !== '0' && creditStr !== 'cod' && creditStr !== '';
      const lastVisitRemark = vLogs[0] ? (vLogs[0]['Remarks'] || '').toLowerCase() : '';
      const isCollectionPending = hasCredit && lastVisitRemark.includes('collection pending');

      let requiresCallFirst = false;
      if (vLogs.length >= 2) {
        const r1 = (vLogs[0]['Remarks'] || '').toLowerCase();
        const r2 = (vLogs[1]['Remarks'] || '').toLowerCase();
        const badKeywords = ['shop closed', 'owner not available'];
        if (badKeywords.some(kw => r1.includes(kw)) && badKeywords.some(kw => r2.includes(kw))) {
          requiresCallFirst = true;
        }
      }

      await prisma.outlet.create({
        data: {
          code: code,
          name: o['Outlet Name'],
          type: o['Type'],
          town: o['Town'],
          normalizedTerritory: normalizeTerritory(o['Town']),
          ownerName: o['Owner Name'],
          phone: o['Phone'] || null,
          onboarded: parseRobustDate(o['Onboarded']),
          creditDays: o['Credit Days'],
          latitude: parseFloat(o['Latitude']) || null,
          longitude: parseFloat(o['Longitude']) || null,
          status: o['Status'],
          isVip,
          billingDropAlert,
          isCollectionPending,
          requiresCallFirst,
          bdmCode: bdms.find(b => b['Territory'] === normalizeTerritory(o['Town']))?.['BDM Code'] || null
        }
      });
    } catch (e) { }
  }

  console.log("Seeding Billing & Visits (Sampled)...");
  for (const b of billings) {
    if (b['Outlet Code']) {
      try {
        await prisma.billingRecord.create({
          data: {
            outletCode: b['Outlet Code'],
            month: b['Month'],
            units: parseInt(b['Units']) || 0,
            value: parseFloat(b['Value']) || 0
          }
        });
      } catch(e) {}
    }
  }

  for (const v of visits) {
    const vDate = parseRobustDate(v['Visit Date']);
    if (v['Outlet Code'] && vDate) {
      try {
        await prisma.visitLog.create({
          data: {
            id: v['Visit ID'],
            bdmCode: v['BDM Code'],
            outletCode: v['Outlet Code'],
            visitDate: vDate,
            checkIn: v['Check In'],
            duration: parseInt(v['Duration (mins)']) || null,
            purpose: v['Purpose'],
            remarks: v['Remarks']
          }
        });
      } catch(e) {}
    }
  }

  console.log("✅ Seed completed successfully!");
}

main()
  .catch((e) => console.error(e))
  .finally(async () => await prisma.$disconnect());
