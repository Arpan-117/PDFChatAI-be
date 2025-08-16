// server.js
const express = require('express');
const multer = require('multer');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const pdf = require('pdf-parse');
const { v4: uuidv4 } = require('uuid');
const OpenAI = require('openai');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Initialize OpenAI (you can replace this with any AI service)
const openai = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENAI_API_KEY
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  }
});

// In-memory storage for PDF data (in production, use a database)
const pdfStore = new Map();

// Helper function to extract text from PDF
const extractTextFromPDF = async (filePath) => {
  try {
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdf(dataBuffer);
    return {
      text: data.text,
      numPages: data.numpages,
      info: data.info
    };
  } catch (error) {
    console.error('Error extracting PDF text:', error);
    throw new Error('Failed to extract text from PDF');
  }
};

// Helper function to chunk text for better processing
const chunkText = (text, chunkSize = 1000) => {
  const chunks = [];
  const words = text.split(' ');
  
  for (let i = 0; i < words.length; i += chunkSize) {
    const chunk = words.slice(i, i + chunkSize).join(' ');
    chunks.push(chunk);
  }
  
  return chunks;
};

// Helper function to find relevant text chunks
const findRelevantChunks = (chunks, query, maxChunks = 3) => {
  // Simple relevance scoring based on keyword matching
  const queryWords = query.toLowerCase().split(' ');
  
  const scoredChunks = chunks.map((chunk, index) => {
    const chunkLower = chunk.toLowerCase();
    let score = 0;
    
    queryWords.forEach(word => {
      const wordCount = (chunkLower.match(new RegExp(word, 'g')) || []).length;
      score += wordCount;
    });
    
    return { chunk, score, index };
  });
  
  return scoredChunks
    .sort((a, b) => b.score - a.score)
    .slice(0, maxChunks)
    .filter(item => item.score > 0);
};

// Routes

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'PDF Chat API is running' });
});

// Upload PDF endpoint
app.post('/api/upload-pdf', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF file uploaded' });
    }

    const filePath = req.file.path;
    const pdfId = req.file.filename;

    // Extract text from PDF
    const pdfData = await extractTextFromPDF(filePath);
    
    // Chunk the text for better processing
    const chunks = chunkText(pdfData.text);

    // Store PDF data in memory (use database in production)
    pdfStore.set(pdfId, {
      id: pdfId,
      originalName: req.file.originalname,
      filePath: filePath,
      text: pdfData.text,
      chunks: chunks,
      numPages: pdfData.numPages,
      uploadTime: new Date(),
      info: pdfData.info
    });

    res.json({
      success: true,
      pdfId: pdfId,
      totalPages: pdfData.numPages,
      textLength: pdfData.text.length,
      chunksCount: chunks.length
    });

  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ 
      error: 'Failed to process PDF', 
      message: error.message 
    });
  }
});

// Chat endpoint
app.post('/api/chat', async (req, res) => {
  try {
    const { message, pdfId } = req.body;

    if (!message || !pdfId) {
      return res.status(400).json({ error: 'Message and pdfId are required' });
    }

    // Get PDF data from store
    const pdfData = pdfStore.get(pdfId);
    if (!pdfData) {
      return res.status(404).json({ error: 'PDF not found' });
    }

    // Find relevant chunks based on the user's question
    const relevantChunks = findRelevantChunks(pdfData.chunks, message);
    
    if (relevantChunks.length === 0) {
      return res.json({
        response: "I couldn't find relevant information in the document to answer your question. Please try rephrasing or asking about different content.",
        citations: []
      });
    }

    // Prepare context for AI
    const context = relevantChunks.map(item => item.chunk).join('\n\n');
    
    // Create prompt for AI
    const prompt = `Based on the following document content, please answer the user's question. Provide specific information and indicate which parts of the document support your answer.

Document Content:
${context}

User Question: ${message}

Please provide a helpful and accurate answer based on the document content. If you reference specific information, try to indicate where in the document it comes from.`;

    // Get AI response (using OpenAI as example)
    let aiResponse;
    if (process.env.OPENAI_API_KEY) {
      try {
        const completion = await openai.chat.completions.create({
          model: "openai/gpt-oss-20b:free",
          messages: [
            {
              role: "system",
              content: "You are a helpful assistant that answers questions based on document content. Always base your answers on the provided document content and be specific about what information supports your response."
            },
            {
              role: "user",
              content: prompt
            }
          ]
          // max_tokens: 500,
          // temperature: 0.7
        });

        // aiResponse = completion.choices[0].message.content;
        aiResponse = completion.choices[0].message;
        console.log(aiResponse);
      } catch (error) {
        console.error('OpenAI API error:', error);
        aiResponse = "I found relevant information in the document, but I'm currently unable to process it with AI. Here's what I found: " + context.substring(0, 300) + "...";
      }
    } else {
      // Fallback response without AI
      aiResponse = "Based on the document content, here's what I found relevant to your question: " + context.substring(0, 400) + "...";
    }

    // Generate citations (simplified - estimate page numbers based on chunk positions)
    const citations = relevantChunks.map(item => {
      const estimatedPage = Math.ceil((item.index + 1) / (pdfData.chunks.length / pdfData.numPages));
      return {
        page: Math.min(estimatedPage, pdfData.numPages),
        text: item.chunk.substring(0, 50) + "..."
      };
    });

    res.json({
      response: aiResponse.content,
      citations: citations,
      relevantChunks: relevantChunks.length
    });

  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ 
      error: 'Failed to process chat message', 
      message: error.message 
    });
  }
});

// Get PDF info endpoint
app.get('/api/pdf/:pdfId', (req, res) => {
  try {
    const { pdfId } = req.params;
    const pdfData = pdfStore.get(pdfId);

    if (!pdfData) {
      return res.status(404).json({ error: 'PDF not found' });
    }

    res.json({
      id: pdfData.id,
      originalName: pdfData.originalName,
      numPages: pdfData.numPages,
      uploadTime: pdfData.uploadTime,
      textLength: pdfData.text.length,
      chunksCount: pdfData.chunks.length
    });

  } catch (error) {
    console.error('Get PDF info error:', error);
    res.status(500).json({ 
      error: 'Failed to get PDF info', 
      message: error.message 
    });
  }
});

// Cleanup PDF endpoint
app.delete('/api/cleanup-pdf', (req, res) => {
  try {
    const { pdfId } = req.body;

    if (!pdfId) {
      return res.status(400).json({ error: 'pdfId is required' });
    }

    const pdfData = pdfStore.get(pdfId);
    if (pdfData) {
      // Delete file from filesystem
      if (fs.existsSync(pdfData.filePath)) {
        fs.unlinkSync(pdfData.filePath);
      }
      
      // Remove from memory store
      pdfStore.delete(pdfId);
    }

    res.json({ success: true, message: 'PDF cleaned up successfully' });

  } catch (error) {
    console.error('Cleanup error:', error);
    res.status(500).json({ 
      error: 'Failed to cleanup PDF', 
      message: error.message 
    });
  }
});

// List all uploaded PDFs (for debugging/admin purposes)
app.get('/api/pdfs', (req, res) => {
  try {
    const pdfs = Array.from(pdfStore.values()).map(pdf => ({
      id: pdf.id,
      originalName: pdf.originalName,
      numPages: pdf.numPages,
      uploadTime: pdf.uploadTime,
      textLength: pdf.text.length
    }));

    res.json({ pdfs, count: pdfs.length });

  } catch (error) {
    console.error('List PDFs error:', error);
    res.status(500).json({ 
      error: 'Failed to list PDFs', 
      message: error.message 
    });
  }
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large. Maximum size is 50MB.' });
    }
  }
  
  res.status(500).json({ 
    error: 'Internal server error', 
    message: error.message 
  });
});

// 404 handler
// app.use('*', (req, res) => {
//   res.status(404).json({ error: 'Endpoint not found' });
// });

// Cleanup function for graceful shutdown
const cleanup = () => {
  console.log('Cleaning up uploaded files...');
  
  // Clean up all uploaded files
  pdfStore.forEach(pdfData => {
    if (fs.existsSync(pdfData.filePath)) {
      fs.unlinkSync(pdfData.filePath);
    }
  });
  
  pdfStore.clear();
  console.log('Cleanup completed');
};

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nReceived SIGINT. Graceful shutdown...');
  cleanup();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\nReceived SIGTERM. Graceful shutdown...');
  cleanup();
  process.exit(0);
});

// Start server
app.listen(PORT, () => {
  console.log(`PDF Chat API server running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  
  if (!process.env.OPENAI_API_KEY) {
    console.warn('⚠️  OPENAI_API_KEY not found. AI responses will be limited.');
  }
});

module.exports = app;