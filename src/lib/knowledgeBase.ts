import { getSupabase } from '@/lib/supabase';

export type KnowledgeGuide = {
  id: string;
  title: string;
  description: string;
  category: string;
  language: 'IT' | 'EN';
  file_path: string;
  file_type: 'md' | 'pdf';
  created_at: string;
  updated_at: string;
};

const BUCKET = 'knowledge-base';

export async function getKnowledgeGuides(): Promise<KnowledgeGuide[]> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('knowledge_base_guides')
    .select('*')
    .order('title', { ascending: true });

  if (error) {
    throw new Error(`Errore caricamento guide: ${error.message}`);
  }

  return (data ?? []) as KnowledgeGuide[];
}

export async function getKnowledgeGuide(
  id: string
): Promise<KnowledgeGuide | null> {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('knowledge_base_guides')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(`Errore caricamento guida: ${error.message}`);
  }

  return data as KnowledgeGuide | null;
}

export async function getKnowledgeFile(
  filePath: string
): Promise<Blob> {
  const supabase = getSupabase();

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .download(filePath);

  if (error) {
    throw new Error(`Errore download guida: ${error.message}`);
  }

  return data;
}

export type ImportKnowledgeGuide = {
  title: string;
  description: string;
  category: string;
  language: 'IT' | 'EN';
  file: File;
  images?: File[];
};

const MAX_FILE_SIZE = 20 * 1024 * 1024;

export async function importKnowledgeGuide(
  input: ImportKnowledgeGuide
): Promise<KnowledgeGuide> {
  const supabase = getSupabase();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Devi effettuare l’accesso per importare una guida.');
  }

  const extension = input.file.name.split('.').pop()?.toLowerCase();

  if (extension !== 'md' && extension !== 'pdf') {
    throw new Error('Sono supportati soltanto documenti Markdown e PDF.');
  }

  if (
    input.file.size === 0 ||
    input.file.size > MAX_FILE_SIZE
  ) {
    throw new Error('Il documento deve avere una dimensione massima di 20 MB.');
  }

  const images = input.images ?? [];

  if (extension === 'pdf' && images.length > 0) {
    throw new Error('Non è possibile associare immagini separate a un PDF.');
  }

  const allowedImageExtensions = ['png', 'jpg', 'jpeg', 'webp'];
  const imageNames = new Set<string>();

  for (const image of images) {
    const imageExtension = image.name.split('.').pop()?.toLowerCase();

    if (!imageExtension || !allowedImageExtensions.includes(imageExtension)) {
      throw new Error(`Formato immagine non supportato: ${image.name}`);
    }

    if (image.size === 0 || image.size > MAX_FILE_SIZE) {
      throw new Error(`Dimensione non valida: ${image.name}`);
    }

    if (image.name === '.' || image.name === '..' ||
        image.name.includes('/') || image.name.includes('\\')) {
      throw new Error(`Nome immagine non valido: ${image.name}`);
    }

    if (imageNames.has(image.name.toLowerCase())) {
      throw new Error(`Nome immagine duplicato: ${image.name}`);
    }

    imageNames.add(image.name.toLowerCase());
  }

  const guideId = crypto.randomUUID();
  const basePath = `guides/${guideId}`;
  const filePath = `${basePath}/document.${extension}`;

  const uploadedPaths: string[] = [];

  try {
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(filePath, input.file, {
        contentType:
          extension === 'pdf'
            ? 'application/pdf'
            : 'text/markdown',
        upsert: false,
      });

    if (uploadError) {
      throw new Error(
        `Errore caricamento documento: ${uploadError.message}`
      );
    }

    uploadedPaths.push(filePath);

    for (const image of images) {
      const imagePath = `${basePath}/images/${image.name}`;

      const imageExtension = image.name
        .split('.')
        .pop()
        ?.toLowerCase();

      const contentType =
        imageExtension === 'png'
          ? 'image/png'
          : imageExtension === 'webp'
            ? 'image/webp'
            : 'image/jpeg';

      const { error: imageError } = await supabase.storage
        .from(BUCKET)
        .upload(imagePath, image, {
          contentType,
          upsert: false,
        });

      if (imageError) {
        throw new Error(
          `Errore caricamento immagine ${image.name}: ${imageError.message}`
        );
      }

      uploadedPaths.push(imagePath);
    }

    const { data, error: insertError } = await supabase
      .from('knowledge_base_guides')
      .insert({
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category,
        language: input.language,
        file_path: filePath,
        file_type: extension,
        created_by: user.id,
      })
      .select()
      .single();

    if (insertError) {
      throw new Error(
        `Errore registrazione guida: ${insertError.message}`
      );
    }

    return data as KnowledgeGuide;
  } catch (error) {
    if (uploadedPaths.length > 0) {
      const { error: cleanupError } = await supabase.storage
        .from(BUCKET)
        .remove(uploadedPaths);

      if (cleanupError) {
        console.error(
          'Impossibile rimuovere alcuni file dopo il fallimento:',
          cleanupError
        );
      }
    }

    throw error;
  }
}

export async function deleteKnowledgeGuide(
  guide: KnowledgeGuide
): Promise<void> {
  const supabase = getSupabase();

  const basePath = guide.file_path.substring(
    0,
    guide.file_path.lastIndexOf('/')
  );

  // Recupera tutte le immagini associate.
  const { data: images, error: listError } =
    await supabase.storage
      .from(BUCKET)
      .list(`${basePath}/images`, {
        limit: 1000,
      });

  if (listError) {
    throw new Error(
      `Errore recupero immagini: ${listError.message}`
    );
  }

  const paths = [
    guide.file_path,
    ...(images ?? [])
      .filter((image) => image.name && image.id)
      .map((image) => `${basePath}/images/${image.name}`),
  ];

  // Elimina i file dallo Storage.
  const { error: storageError } =
    await supabase.storage
      .from(BUCKET)
      .remove(paths);

  if (storageError) {
    throw new Error(
      `Errore eliminazione file: ${storageError.message}`
    );
  }

  // Elimina il record dal database.
  const { error: databaseError } = await supabase
    .from('knowledge_base_guides')
    .delete()
    .eq('id', guide.id);

  if (databaseError) {
    throw new Error(
      `File eliminati, ma errore database: ${databaseError.message}`
    );
  }
}