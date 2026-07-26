// Seeds the database with sample data for development/demo purposes.
// Run with: npm run seed
const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const connectDB = require('../config/db');

const User = require('../models/User');
const Category = require('../models/Category');
const Book = require('../models/Book');

const run = async () => {
  await connectDB();

  console.log('Clearing existing sample collections...');
  await Promise.all([User.deleteMany(), Category.deleteMany(), Book.deleteMany()]);

  console.log('Creating users...');
  const admin = await User.create({
    name: 'System Admin',
    email: 'admin@library.com',
    password: 'Admin@123',
    role: 'admin',
  });

  const librarian = await User.create({
    name: 'Jane Librarian',
    email: 'librarian@library.com',
    password: 'Librarian@123',
    role: 'librarian',
    department: 'Library Services',
  });

  const student = await User.create({
    name: 'John Student',
    email: 'student@library.com',
    password: 'Student@123',
    role: 'student',
    studentId: 'STU-2024-001',
    department: 'Computer Science',
    phone: '+1-555-0100',
  });

  console.log('Creating categories...');
  const categoryNames = [
    'Computer Science',
    'Fiction',
    'Mathematics',
    'Science',
    'History',
    'Biography',
    'Business',
    'Self-Help',
  ];
  const categories = await Category.insertMany(categoryNames.map((name) => ({ name })));
  const catByName = Object.fromEntries(categories.map((c) => [c.name, c._id]));

  console.log('Creating books...');
  const books = [
    {
      title: 'Clean Code',
      author: 'Robert C. Martin',
      publisher: 'Prentice Hall',
      isbn: '9780132350884',
      category: catByName['Computer Science'],
      language: 'English',
      totalCopies: 5,
      availableCopies: 5,
      description: 'A handbook of agile software craftsmanship.',
      publishedYear: 2008,
      borrowCount: 34,
    },
    {
      title: 'Introduction to Algorithms',
      author: 'Thomas H. Cormen',
      publisher: 'MIT Press',
      isbn: '9780262033848',
      category: catByName['Computer Science'],
      language: 'English',
      totalCopies: 4,
      availableCopies: 3,
      description: 'Comprehensive textbook covering a broad range of algorithms.',
      publishedYear: 2009,
      borrowCount: 28,
    },
    {
      title: 'The Great Gatsby',
      author: 'F. Scott Fitzgerald',
      publisher: 'Scribner',
      isbn: '9780743273565',
      category: catByName['Fiction'],
      language: 'English',
      totalCopies: 6,
      availableCopies: 6,
      description: 'A classic novel of the Jazz Age.',
      publishedYear: 1925,
      borrowCount: 45,
    },
    {
      title: 'A Brief History of Time',
      author: 'Stephen Hawking',
      publisher: 'Bantam Books',
      isbn: '9780553380163',
      category: catByName['Science'],
      language: 'English',
      totalCopies: 3,
      availableCopies: 2,
      description: 'An exploration of cosmology for general readers.',
      publishedYear: 1988,
      borrowCount: 22,
    },
    {
      title: 'Sapiens: A Brief History of Humankind',
      author: 'Yuval Noah Harari',
      publisher: 'Harper',
      isbn: '9780062316097',
      category: catByName['History'],
      language: 'English',
      totalCopies: 4,
      availableCopies: 4,
      description: 'A survey of the history of humankind.',
      publishedYear: 2011,
      borrowCount: 39,
    },
    {
      title: 'Steve Jobs',
      author: 'Walter Isaacson',
      publisher: 'Simon & Schuster',
      isbn: '9781451648539',
      category: catByName['Biography'],
      language: 'English',
      totalCopies: 3,
      availableCopies: 3,
      description: 'The exclusive biography of Steve Jobs.',
      publishedYear: 2011,
      borrowCount: 19,
    },
    {
      title: 'Atomic Habits',
      author: 'James Clear',
      publisher: 'Avery',
      isbn: '9780735211292',
      category: catByName['Self-Help'],
      language: 'English',
      totalCopies: 5,
      availableCopies: 4,
      description: 'An easy and proven way to build good habits and break bad ones.',
      publishedYear: 2018,
      borrowCount: 51,
    },
    {
      title: 'Calculus: Early Transcendentals',
      author: 'James Stewart',
      publisher: 'Cengage',
      isbn: '9781285741550',
      category: catByName['Mathematics'],
      language: 'English',
      totalCopies: 4,
      availableCopies: 4,
      description: 'A comprehensive calculus textbook.',
      publishedYear: 2015,
      borrowCount: 15,
    },
  ];
  await Book.insertMany(books);

  console.log('\nSeed complete!');
  console.log('----------------------------------------');
  console.log('Sample login credentials:');
  console.log(`  Admin:     admin@library.com / Admin@123`);
  console.log(`  Librarian: librarian@library.com / Librarian@123`);
  console.log(`  Student:   student@library.com / Student@123`);
  console.log('----------------------------------------');

  await mongoose.connection.close();
  process.exit(0);
};

run().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
