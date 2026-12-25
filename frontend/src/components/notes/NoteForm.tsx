import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { FaUpload, FaLink, FaBookOpen, FaFilePdf, FaFileWord, FaFileExcel, FaFileImage, FaFile, FaRobot, FaCheckCircle, FaFilePowerpoint, FaFileCsv, FaFileAlt, FaFileArchive } from 'react-icons/fa';
import { useNotesStore } from '../../store/notesStore';
import { useTagsStore } from '../../store/tagsStore';
import type { NoteFormData, Note, ResourceType, Course } from '../../types';
import { RESOURCE_TYPES } from '../../types';
import TagSelector from './TagSelector';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Course data with appropriate semester counts
const COURSES: Course[] = [
  // Undergraduate Courses
  { id: 'bsc-cs', name: 'B.Sc. Computer Science', code: 'BSC-CS', department: 'Science', color: '#3b82f6' },
  { id: 'btech-it', name: 'B.Tech. Information Technology', code: 'BTECH-IT', department: 'Engineering', color: '#0ea5e9' },
  { id: 'bcom-gen', name: 'B.Com. General', code: 'BCOM', department: 'Commerce', color: '#10b981' },
  { id: 'bcom-ca', name: 'B.Com. Computer Applications', code: 'BCOM-CA', department: 'Commerce', color: '#14b8a6' },
  { id: 'ba-eng', name: 'B.A. English', code: 'BA-ENG', department: 'Arts', color: '#f59e0b' },
  { id: 'ba-hist', name: 'B.A. History', code: 'BA-HIS', department: 'Arts', color: '#d97706' },
  { id: 'ba-eco', name: 'B.A. Economics', code: 'BA-ECO', department: 'Arts', color: '#ef4444' },
  { id: 'ba-soc', name: 'B.A. Sociology', code: 'BA-SOC', department: 'Arts', color: '#dc2626' },
  { id: 'bba', name: 'BBA (Bachelor of Business Admin.)', code: 'BBA', department: 'Business', color: '#8b5cf6' },
  { id: 'bca', name: 'BCA (Bachelor of Computer Apps.)', code: 'BCA', department: 'Computer Applications', color: '#6366f1' },

  // Postgraduate Courses
  { id: 'msc-cs', name: 'M.Sc. Computer Science', code: 'MSC-CS', department: 'Science', color: '#3b82f6' },
  { id: 'mtech-cs', name: 'M.Tech. Computer Science', code: 'MTECH-CS', department: 'Engineering', color: '#0ea5e9' },
  { id: 'mtech-it', name: 'M.Tech. Information Technology', code: 'MTECH-IT', department: 'Engineering', color: '#0891b2' },
  { id: 'mcom-gen', name: 'M.Com. General', code: 'MCOM', department: 'Commerce', color: '#10b981' },
  { id: 'mcom-fin', name: 'M.Com. Finance', code: 'MCOM-FIN', department: 'Commerce', color: '#059669' },
  { id: 'mcom-ca', name: 'M.Com. Computer Applications', code: 'MCOM-CA', department: 'Commerce', color: '#14b8a6' },
  { id: 'ma-eng', name: 'M.A. English', code: 'MA-ENG', department: 'Arts', color: '#f59e0b' },
  { id: 'ma-hist', name: 'M.A. History', code: 'MA-HIS', department: 'Arts', color: '#d97706' },
  { id: 'ma-eco', name: 'M.A. Economics', code: 'MA-ECO', department: 'Arts', color: '#ef4444' },
  { id: 'ma-soc', name: 'M.A. Sociology', code: 'MA-SOC', department: 'Arts', color: '#dc2626' },
  { id: 'mba', name: 'MBA (Master of Business Admin.)', code: 'MBA', department: 'Business', color: '#8b5cf6' },
  { id: 'mca', name: 'MCA (Master of Computer Apps.)', code: 'MCA', department: 'Computer Applications', color: '#6366f1' },
];

interface NoteFormProps {
  initialData?: Partial<Note> & { resourceType?: ResourceType };
  isEditing?: boolean;
}

const NoteForm = ({ initialData, isEditing = false }: NoteFormProps) => {
  const navigate = useNavigate();
  const { createNote, updateNote, isLoading } = useNotesStore();
  const { tags, fetchTags } = useTagsStore();

  // Predefined semesters
  const semesters = ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6', 'Sem 7', 'Sem 8'];

  // State for course category
  const [courseCategory, setCourseCategory] = useState<'undergraduate' | 'postgraduate'>('undergraduate');

  // Filter courses by category
  const filteredCourses = COURSES.filter(course => {
    if (courseCategory === 'undergraduate') {
      return course.id.startsWith('b');
    } else {
      return course.id.startsWith('m');
    }
  });

  // Default form values
  const defaultFormData: NoteFormData = {
    title: '',
    description: '',
    externalUrl: '',
    semester: 'Sem 1',
    courseId: '',
    resourceType: 'lecture_notes' as ResourceType,
    tags: [],
    file: null
  };

  const [formData, setFormData] = useState<NoteFormData>({
    ...defaultFormData,
    ...initialData,
    resourceType: (initialData?.resourceType as ResourceType) || 'lecture_notes' as ResourceType,
    externalUrl: initialData?.externalUrl || '',
    courseId: initialData?.courseId || '',
    tags: initialData?.tags?.map(t => t.tag.name) || []
  });

  // For the file input
  const [fileName, setFileName] = useState<string>('');
  const [fileType, setFileType] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AI Auto-fill state
  const [isExtractingMetadata, setIsExtractingMetadata] = useState<boolean>(false);
  const [aiSuggestions, setAiSuggestions] = useState<any>(null);

  useEffect(() => {
    fetchTags();
  }, [fetchTags]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'resourceType') {
      setFormData(prev => ({ ...prev, [name]: value as ResourceType }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  // AI Auto-fill: Extract metadata from uploaded file
  const extractMetadataFromFile = async (file: File) => {
    setIsExtractingMetadata(true);
    toast.loading('AI is analyzing your document...', { id: 'ai-extract' });

    try {
      const token = localStorage.getItem('token');
      const formDataToSend = new FormData();
      formDataToSend.append('file', file);

      const response = await axios.post(
        `${API_URL}/upload/extract-metadata`,
        formDataToSend,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'multipart/form-data'
          }
        }
      );

      if (response.data.metadata) {
        const metadata = response.data.metadata;
        setAiSuggestions(metadata);

        // Auto-fill form fields with AI suggestions
        setFormData(prev => ({
          ...prev,
          title: metadata.title || prev.title,
          description: metadata.description || prev.description,
          tags: metadata.suggestedTags && metadata.suggestedTags.length > 0
            ? metadata.suggestedTags
            : prev.tags,
          semester: metadata.detectedSemester || prev.semester
        }));

        toast.success(
          `✨ AI filled the form! (Confidence: ${metadata.confidence})`,
          { id: 'ai-extract', duration: 4000 }
        );
      } else {
        toast.error('Could not extract metadata. Please fill manually.', { id: 'ai-extract' });
      }
    } catch (error: any) {
      console.error('Metadata extraction failed:', error);
      toast.error('AI analysis failed. Please fill the form manually.', { id: 'ai-extract' });
    } finally {
      setIsExtractingMetadata(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    console.log('File selected:', file?.name, file?.type, file?.size);

    if (file) {
      // Check file type (MIME or extension-based)
      const allowedMimeTypes = new Set([
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/plain',
        'text/csv',
        'text/tab-separated-values',
        'application/rtf',
        'text/rtf',
        'application/vnd.oasis.opendocument.text',
        'application/vnd.oasis.opendocument.spreadsheet',
        'application/vnd.oasis.opendocument.presentation',
        'image/jpeg',
        'image/png',
        'image/gif',
        'image/bmp',
        'image/webp',
        'image/tiff',
        'application/zip',
        'application/x-rar-compressed',
        'application/vnd.rar',
        'application/octet-stream', // generic fallback used by some browsers for docx/pptx
      ]);

      const allowedExts = new Set([
        'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx',
        'txt', 'csv', 'tsv', 'rtf', 'odt', 'odp', 'ods',
        'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'tif', 'tiff',
        'zip', 'rar',
      ]);

      const fileExt = (file.name.split('.').pop() || '').toLowerCase();
      const isAllowed =
        allowedExts.has(fileExt) &&
        (!file.type || allowedMimeTypes.has(file.type));

      console.log('File type check:', file.type, 'ext:', fileExt, 'allowed:', isAllowed);

      if (!isAllowed) {
        toast.error(`"${file.name}" is not a supported file type.`);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      // Check file size (max 25MB)
      console.log('Checking file size:', file.size, 'max:', 25 * 1024 * 1024);
      if (file.size > 25 * 1024 * 1024) {
        toast.error('File size should be less than 25MB');
        // Reset the file input
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        return;
      }

      // Determine document type from MIME or extension
      let documentType = 'Document';
      const ext2 = (file.name.split('.').pop() || '').toLowerCase();
      if (file.type === 'application/pdf' || ext2 === 'pdf') {
        documentType = 'PDF';
      } else if (['application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.type) || ['doc', 'docx', 'odt', 'rtf'].includes(ext2)) {
        documentType = 'Word Document';
      } else if (['application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'].includes(file.type) || ['ppt', 'pptx', 'odp'].includes(ext2)) {
        documentType = 'Presentation';
      } else if (['application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'].includes(file.type) || ['xls', 'xlsx', 'ods'].includes(ext2)) {
        documentType = 'Excel Spreadsheet';
      } else if (file.type === 'text/csv' || ext2 === 'csv' || ext2 === 'tsv') {
        documentType = 'CSV File';
      } else if (file.type === 'text/plain' || ext2 === 'txt') {
        documentType = 'Text File';
      } else if (file.type.startsWith('image/')) {
        documentType = 'Image';
      } else if (['zip', 'rar'].includes(ext2)) {
        documentType = 'Archive';
      }

      console.log('Setting document type:', documentType);

      // Create a new File object to ensure it's properly handled
      const fileToUpload = new File([file], file.name, { type: file.type });

      setFormData(prev => ({ ...prev, file: fileToUpload }));
      setFileName(file.name);
      setFileType(documentType);

      // AI Auto-fill: Extract metadata from the uploaded file
      await extractMetadataFromFile(fileToUpload);
    } else {
      // Clear file data if no file selected
      setFormData(prev => ({ ...prev, file: null }));
      setFileName('');
      setFileType('');
      setAiSuggestions(null);
    }
  };

  const handleTagsChange = (selectedTags: string[]) => {
    setFormData(prev => ({ ...prev, tags: selectedTags }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('Form submitted with data:', formData);
    console.log('File details:', formData.file?.name, formData.file?.type, formData.file?.size);

    try {
      if (isEditing && initialData?.id) {
        console.log('Updating note:', initialData.id);
        await updateNote(initialData.id, formData);
        toast.success('Note updated successfully!');
        navigate(`/notes/${initialData.id}`);
      } else {
        console.log('Creating new note');
        await createNote(formData);
        toast.success('Note created successfully!');
        navigate('/notes');
      }
    } catch (error: any) {
      console.error('Form submission error:', error);
      toast.error(error.response?.data?.error || 'Failed to save note');
    }
  };

  return (
    <div className="glass rounded-xl p-5 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="gradient-text text-xl font-bold">
          {isEditing ? 'Edit Note' : 'Upload New Note'}
        </h1>
        {aiSuggestions && (
          <div className="flex items-center gap-2 px-3 py-1 bg-blue-500/10 border border-blue-400/30 rounded-full text-xs text-blue-300">
            <FaRobot className="text-blue-400" />
            <FaCheckCircle className="text-green-400" />
            <span>
              AI Auto-Filled (
              <span
                className={`font-semibold ${
                  aiSuggestions.confidence === 'high'
                    ? 'text-green-400'
                    : aiSuggestions.confidence === 'medium'
                      ? 'text-yellow-400'
                      : 'text-orange-400'
                }`}
              >
                {aiSuggestions.confidence}
              </span>
              )
            </span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left Column: File Upload (AI Auto-Fill) + Title + Description */}
          <div className="space-y-3.5">
            <div>
              <label htmlFor="file" className="block text-light text-xs font-semibold mb-1.5 flex items-center">
                <FaUpload className="text-blue-400 mr-1.5" /> Upload Document (Optional · AI Auto-Fill)
              </label>

              <div className="flex items-center gap-3 p-2.5 bg-dark-lighter/70 border border-dashed border-dark-accent rounded-lg">
                <label
                  htmlFor="file"
                  className="gradient-border bg-dark px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer hover:bg-dark-light transition-colors flex-shrink-0"
                >
                  {isExtractingMetadata ? 'Analyzing...' : 'Choose File'}
                </label>
                <input
                  type="file"
                  id="file"
                  name="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  className="hidden"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.tsv,.rtf,.odt,.odp,.ods,.jpg,.jpeg,.png,.gif,.bmp,.webp,.tif,.tiff,.zip,.rar"
                />
                <span className="text-xs text-light-darker flex items-center min-w-0 truncate">
                  {fileName ? (
                    <>
                      {fileType === 'PDF' && <FaFilePdf className="text-red-500 mr-1.5 flex-shrink-0" />}
                      {fileType === 'Word Document' && <FaFileWord className="text-blue-500 mr-1.5 flex-shrink-0" />}
                      {fileType === 'Presentation' && <FaFilePowerpoint className="text-orange-500 mr-1.5 flex-shrink-0" />}
                      {fileType === 'Excel Spreadsheet' && <FaFileExcel className="text-green-500 mr-1.5 flex-shrink-0" />}
                      {fileType === 'CSV File' && <FaFileCsv className="text-teal-500 mr-1.5 flex-shrink-0" />}
                      {fileType === 'Text File' && <FaFileAlt className="text-yellow-500 mr-1.5 flex-shrink-0" />}
                      {fileType === 'Image' && <FaFileImage className="text-purple-500 mr-1.5 flex-shrink-0" />}
                      {fileType === 'Archive' && <FaFileArchive className="text-gray-400 mr-1.5 flex-shrink-0" />}
                      {fileType === 'Document' && <FaFile className="text-gray-400 mr-1.5 flex-shrink-0" />}
                      <span className="truncate">{fileName}</span>
                    </>
                  ) : initialData?.fileUrl ? (
                    'Current file will be kept'
                  ) : (
                    'PDF, Office, Text, Image, ZIP/RAR (max 25MB)'
                  )}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="title" className="block text-light text-xs font-semibold mb-1">
                Title *
              </label>
              <input
                type="text"
                id="title"
                name="title"
                value={formData.title}
                onChange={handleChange}
                className="bg-dark-lighter border border-dark-accent rounded-md px-3 py-1.5 text-sm w-full text-light focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent"
                required
              />
            </div>

            <div>
              <label htmlFor="description" className="block text-light text-xs font-semibold mb-1">
                Description *
              </label>
              <textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={4}
                className="bg-dark-lighter border border-dark-accent rounded-md px-3 py-1.5 text-sm w-full text-light focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent resize-none"
                required
              />
            </div>
          </div>

          {/* Right Column: Course Category + Course/Semester + Resource Type + Tags + External URL */}
          <div className="space-y-3.5">
            <div>
              <label className="block text-light text-xs font-semibold mb-1 flex items-center">
                <FaBookOpen className="text-blue-400 mr-1.5" /> Course Category
              </label>
              <div className="flex border border-dark-accent rounded-md overflow-hidden text-xs font-medium">
                <button
                  type="button"
                  className={`flex-1 py-1.5 ${courseCategory === 'undergraduate' ? 'bg-blue-500/30 text-blue-400' : 'bg-dark-lighter text-light'}`}
                  onClick={() => setCourseCategory('undergraduate')}
                >
                  Undergraduate
                </button>
                <button
                  type="button"
                  className={`flex-1 py-1.5 ${courseCategory === 'postgraduate' ? 'bg-blue-500/30 text-blue-400' : 'bg-dark-lighter text-light'}`}
                  onClick={() => setCourseCategory('postgraduate')}
                >
                  Postgraduate
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="courseId" className="block text-light text-xs font-semibold mb-1">
                  Course *
                </label>
                <select
                  id="courseId"
                  name="courseId"
                  value={formData.courseId}
                  onChange={handleChange}
                  className="bg-dark-lighter border border-dark-accent rounded-md px-2.5 py-1.5 text-sm w-full text-light focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent"
                  required
                >
                  <option value="">Select Course</option>
                  {filteredCourses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name} ({course.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="semester" className="block text-light text-xs font-semibold mb-1">
                  Semester *
                </label>
                <select
                  id="semester"
                  name="semester"
                  value={formData.semester}
                  onChange={handleChange}
                  className="bg-dark-lighter border border-dark-accent rounded-md px-2.5 py-1.5 text-sm w-full text-light focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent"
                  required
                >
                  {semesters.map((semester) => (
                    <option key={semester} value={semester}>
                      {semester}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="resourceType" className="block text-light text-xs font-semibold mb-1">
                  Resource Type *
                </label>
                <select
                  id="resourceType"
                  name="resourceType"
                  value={formData.resourceType}
                  onChange={handleChange}
                  className="bg-dark-lighter border border-dark-accent rounded-md px-2.5 py-1.5 text-sm w-full text-light focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent"
                  required
                >
                  {Object.entries(RESOURCE_TYPES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="externalUrl" className="block text-light text-xs font-semibold mb-1 flex items-center">
                  <FaLink className="text-blue-400 mr-1" /> External URL
                </label>
                <input
                  type="url"
                  id="externalUrl"
                  name="externalUrl"
                  value={formData.externalUrl || ''}
                  onChange={handleChange}
                  className="bg-dark-lighter border border-dark-accent rounded-md px-2.5 py-1.5 text-sm w-full text-light focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent"
                  placeholder="https://example.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-light text-xs font-semibold mb-1">
                Tags *
              </label>
              <TagSelector
                availableTags={tags.map(tag => tag.name)}
                selectedTags={formData.tags}
                onChange={handleTagsChange}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-5 pt-4 border-t border-line/20">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="gradient-border bg-dark px-4 py-1.5 text-sm rounded-md font-medium hover:bg-dark-light transition-colors"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={isLoading}
            className="bg-indigo text-white px-5 py-1.5 text-sm rounded-md font-medium hover:bg-indigo-light disabled:opacity-50 transition-colors"
          >
            {isLoading ? 'Saving...' : isEditing ? 'Update Note' : 'Create Note'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default NoteForm; 