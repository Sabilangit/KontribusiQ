import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10);

  // 1. Buat Mata Kuliah
  const mk = await prisma.mataKuliah.upsert({
    where: { kodeMk: 'TI-304' },
    update: {},
    create: {
      kodeMk: 'TI-304',
      namaMk: 'Rekayasa Perangkat Lunak',
      semester: 'Ganjil 2026/2027',
    },
  });

  // 2. Buat Akun Pengguna (Admin, Dosen, Ketua, 2 Anggota)
  await prisma.user.upsert({
    where: { email: 'admin@kampus.ac.id' },
    update: {},
    create: { nama: 'Admin Akademik', email: 'admin@kampus.ac.id', passwordHash, globalRole: 'ADMIN' },
  });

  await prisma.user.upsert({
    where: { email: 'dosen@kampus.ac.id' },
    update: {},
    create: { nama: 'Dr. Budi Santoso, M.Kom', email: 'dosen@kampus.ac.id', passwordHash, globalRole: 'DOSEN' },
  });

  const ketua = await prisma.user.upsert({
    where: { email: 'ketua@mhs.ac.id' },
    update: {},
    create: { nama: 'Sabil Ahmad', email: 'ketua@mhs.ac.id', nim: '250101001', passwordHash, globalRole: 'MAHASISWA' },
  });

  const anggota1 = await prisma.user.upsert({
    where: { email: 'naufal@mhs.ac.id' },
    update: {},
    create: { nama: 'Naufal Pratama', email: 'naufal@mhs.ac.id', nim: '250101002', passwordHash, globalRole: 'MAHASISWA' },
  });

  const anggota2 = await prisma.user.upsert({
    where: { email: 'adam@mhs.ac.id' },
    update: {},
    create: { nama: 'Adam Malik', email: 'adam@mhs.ac.id', nim: '250101003', passwordHash, globalRole: 'MAHASISWA' },
  });

  // 3. Buat 1 Proyek Kelompok Contoh
  const proyek = await prisma.proyek.upsert({
    where: { kodeUndangan: 'RPL-KLP01' },
    update: {},
    create: {
      mataKuliahId: mk.id,
      creatorId: ketua.id,
      namaProyek: 'Pengembangan Aplikasi KontribusiQ',
      deskripsi: 'Proyek akhir mata kuliah Rekayasa Perangkat Lunak',
      kodeUndangan: 'RPL-KLP01',
      tenggatAkhir: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 hari dari sekarang
      members: {
        create: [
          { userId: ketua.id, projectRole: 'KETUA', isCoVerifier: true },
          { userId: anggota1.id, projectRole: 'ANGGOTA', isCoVerifier: true }, // Co-Verifier
          { userId: anggota2.id, projectRole: 'ANGGOTA', isCoVerifier: false },
        ],
      },
    },
  });

  console.log('Seeding berhasil! Kode Undangan Proyek:', proyek.kodeUndangan);
  console.log('Login semua akun menggunakan password: password123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });