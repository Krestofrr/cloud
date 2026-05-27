// Фоновый обработчик файлов
self.onmessage = function(e) {
    const { action, data } = e.data;
    
    switch (action) {
        case 'processFiles':
            const processed = data.files.map(file => ({
                name: file.name,
                size: file.size,
                type: file.type,
                lastModified: file.lastModified
            }));
            self.postMessage({ action: 'processed', data: processed });
            break;
            
        case 'calculateHash':
            // Вычисление хэша файла для проверки целостности
            calculateFileHash(data.file).then(hash => {
                self.postMessage({ action: 'hashCalculated', hash });
            });
            break;
            
        case 'compress':
            // Сжатие данных перед отправкой
            const compressed = compressData(data);
            self.postMessage({ action: 'compressed', data: compressed });
            break;
    }
};

async function calculateFileHash(file) {
    const buffer = await file.arrayBuffer();
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hash))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}

function compressData(data) {
    // Простая компрессия (реализуйте по необходимости)
    return data;
}