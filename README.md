# AI Powered PDF Analyzer Backend

A Node.js and Express backend API for the AI Powered PDF Analyzer application that allows users to upload PDF documents and ask questions about it through a chat interface.

## Features

- **PDF Upload & Processing**: Upload large PDF files and extract text content
- **Text Chunking**: Intelligent text chunking for better AI processing
- **Chat Interface**: RESTful API for chat interactions with PDF content
- **AI Integration**: OpenAI integration for intelligent responses (optional)
- **Citation System**: Automatic citation generation with page references
- **File Management**: Automatic cleanup and storage management
- **Error Handling**: Comprehensive error handling and validation
- **CORS Support**: Configured for frontend integration

## Prerequisites

- Node.js 16.0.0 or higher (recommended v22.18.0)
- npm 8.0.0 or higher (recommended 10.2.5)
- OpenAI API key (optional, for AI responses)

## Installation

1. **Clone the repository** (or create a new directory):
```bash
mkdir pdf-chat-backend
cd pdf-chat-backend
```

2. **Initialize the project and install dependencies**:
```bash
npm init -y
npm install
```

3. **Create the project files**:
   - Copy the `server.js` file to your project root
   - Copy the `package.json` content
   - Create a `.env` file with your configuration

4. **Set up environment variables**:
```bash
cp .env.example .env
# Edit .env with your actual values
```

5. **Create uploads directory**:
```bash
mkdir uploads
```

## Configuration

### Environment Variables

Create a `.env` file in your project root:

```env
# Server Configuration
PORT=your_preferred_port_number
NODE_ENV=your_preferred_environment_name

# OpenAI Configuration (optional)
OPENAI_API_KEY=your_openai_api_key_here

# File Upload Configuration
MAX_FILE_SIZE=52428800
UPLOAD_DIR=./uploads
```

### OpenAI Setup (Optional)

1. Get an API key from [OpenAI](https://platform.openai.com/api-keys) or (https://openrouter.ai/models?fmt=table)
2. Add it to your `.env` file
3. The app will work without it, but responses will be basic text extraction

## Usage

### Development Mode
```bash
npm start
```

### Production Mode
```bash
npm start
```

### Testing
```bash
npm test
```

The server will start on the configured port (default: 3001).

## API Endpoints

### Health Check
```
GET /api/health
```
Returns server status.

### Upload PDF
```
POST /api/upload-pdf
Content-Type: multipart/form-data
Field: pdf (file)
```
**Response:**
```json
{
  "success": true,
  "pdfId": "uuid-filename.pdf",
  "totalPages": 10,
  "textLength": 5000,
  "chunksCount": 15
}
```

### Chat with PDF
```
POST /api/chat
Content-Type: application/json
{
  "message": "What is this document about?",
  "pdfId": "uuid-filename.pdf"
}
```
**Response:**
```json
{
  "response": "This document discusses...",
  "citations": [
    {
      "page": 1,
      "text": "Introduction section..."
    }
  ],
  "relevantChunks": 3
}
```

### Get PDF Information
```
GET /api/pdf/:pdfId
```
Returns metadata about an uploaded PDF.

### Cleanup PDF
```
DELETE /api/cleanup-pdf
Content-Type: application/json
{
  "pdfId": "uuid-filename.pdf"
}
```
Removes PDF from storage and filesystem.

### List All PDFs (Debug)
```
GET /api/pdfs
```
Returns list of all uploaded PDFs.

## File Structure

```
pdf-chat-backend/
├── server.js              # Main server file
├── package.json           # Project dependencies
├── .env                   # Environment variables
├── package-lock.json      # Exact, versioned dependency tree
├── .gitignore             # Git ignore rules
├── uploads/               # PDF storage directory
└── README.md              # This file
```

## Architecture

### Text Processing Pipeline

1. **Upload**: PDF file uploaded via multipart form
2. **Extraction**: Text extracted using pdf-parse library
3. **Chunking**: Text divided into searchable chunks
4. **Storage**: Metadata and chunks stored in memory (easily replaceable with database)
5. **Search**: Relevant chunks found using keyword matching
6. **AI Processing**: OpenAI generates responses based on relevant content
7. **Citation**: Page numbers estimated based on chunk positions

### Memory Management

- In-memory storage for development (use database for production)
- Automatic file cleanup on server shutdown
- PDF cleanup endpoint for manual cleanup

## Production Considerations

### Database Integration
Replace in-memory storage with a proper database:

```javascript
// Example with PostgreSQL
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});
```

### Vector Database for Better Search
Consider using vector databases for semantic search:
- Pinecone
- Weaviate
- Chroma
- Qdrant

### Enhanced Security
- Add authentication middleware
- Implement rate limiting
- Add request validation
- Use helmet for security headers

### File Storage
- Use cloud storage (AWS S3, Google Cloud Storage)
- Implement proper file versioning
- Add file encryption

### Caching
- Redis for response caching
- Implement query result caching

## Error Handling

The API includes comprehensive error handling for:
- File upload errors (size, type, corruption)
- PDF processing errors
- AI service errors
- Network timeouts
- Invalid requests

## Development

### Code Style
```bash
npm run lint          # Check code style
npm run lint:fix      # Fix code style issues
```

### Testing
```bash
npm test              # Run all tests
npm run test:watch    # Run tests in watch mode
```

### Debugging
Set `NODE_ENV=development` for detailed error messages and logging.

## Deployment

### Docker (Optional)
```dockerfile
FROM node:16-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3001
CMD ["npm", "start"]
```

### PM2 (Production Process Manager)
```bash
npm install -g pm2
pm2 start server.js --name pdf-chat-api
```

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the ISC License

## Support

For support, create an issue in the repository.