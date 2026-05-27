// assets/script.js v2.3 – полная переработка выделения, скачивания, контекстного меню, убрана панель действий
document.addEventListener('DOMContentLoaded', function() {
    // Глобальные переменные
    let currentPath = '';
    let selectedFiles = new Set();
    let currentView = 'grid';
    let currentUser = null;
    let currentTheme = 'auto';
    let currentLanguage = 'ru';
    let currentSection = 'all';
    let uploadQueue = [];
    let isUploading = false;
    let totalUploaded = 0;
    let totalToUpload = 0;
    let currentSort = 'name-asc';
    let dragTarget = null;

    // Инициализация
    async function init() {
        try {
            await loadUserData();
            await loadFiles();
            loadSettings();
            setupEventListeners();
            setupDragAndDrop();
            setupKeyboardShortcuts();
            setupSmartSearch();
            setupOfflineSupport();
            setupMobileFeatures();
            checkTheme();
            updateStoragePeriodically();
            updateQRVisibility();

            fetch('server/cleanup_sessions.php').catch(err => console.warn('Cleanup sessions failed:', err));

            setTimeout(() => {
                document.querySelector('.preloader').classList.add('hidden');
                document.getElementById('app').classList.remove('hidden');
            }, 500);
        } catch (error) {
            console.error('Initialization error:', error);
            setTimeout(() => {
                document.querySelector('.preloader').classList.add('hidden');
                document.getElementById('app').classList.remove('hidden');
                showNotification('Ошибка загрузки', 'error');
            }, 1000);
        }
    }

    // Мобильные функции
    function setupMobileFeatures() {
        const mobileSearchToggle = document.getElementById('mobile-search-toggle');
        const header = document.querySelector('.main-header');
        const searchBox = document.getElementById('global-search');
        const searchClear = document.getElementById('search-clear');

        if (mobileSearchToggle) {
            mobileSearchToggle.addEventListener('click', (e) => {
                e.stopPropagation();
                header.classList.add('header-search-active');
                searchBox.focus();
            });
        }

        document.addEventListener('click', (e) => {
            if (header.classList.contains('header-search-active')) {
                if (!searchBox.contains(e.target) && !mobileSearchToggle.contains(e.target)) {
                    header.classList.remove('header-search-active');
                }
            }
        });

        if (searchClear) {
            searchClear.addEventListener('click', () => {
                if (window.innerWidth <= 768) {
                    header.classList.remove('header-search-active');
                }
            });
        }

        const mobileSortToggle = document.getElementById('mobile-sort-toggle');
        const sortMenu = document.getElementById('sort-menu');
        const sortMenuClose = sortMenu?.querySelector('.sort-menu-close');
        const sortItems = sortMenu?.querySelectorAll('.sort-item');
        const sortSelect = document.getElementById('sort-select');

        if (mobileSortToggle && sortMenu) {
            mobileSortToggle.addEventListener('click', () => {
                sortMenu.classList.add('active');
            });

            const closeSortMenu = () => sortMenu.classList.remove('active');

            if (sortMenuClose) sortMenuClose.addEventListener('click', closeSortMenu);

            sortItems.forEach(item => {
                item.addEventListener('click', () => {
                    const sortValue = item.dataset.sort;
                    sortSelect.value = sortValue;
                    sortItems.forEach(i => i.classList.remove('active'));
                    item.classList.add('active');
                    loadFiles(currentPath);
                    closeSortMenu();
                });
            });

            document.addEventListener('click', (e) => {
                if (sortMenu.classList.contains('active') &&
                    !sortMenu.contains(e.target) &&
                    !mobileSortToggle.contains(e.target)) {
                    closeSortMenu();
                }
            });
        }

        window.addEventListener('resize', () => {
            if (window.innerWidth > 768) header.classList.remove('header-search-active');
            updateQRVisibility();
        });
    }

    function updateSortMenuActive() {
        document.querySelectorAll('.sort-item').forEach(item => {
            item.classList.toggle('active', item.dataset.sort === currentSort);
        });
    }

    async function loadUserData() {
        try {
            const response = await fetch('server/get_user.php');
            const data = await response.json();
            if (data.success) {
                currentUser = data;
                updateUserInterface();
                if (data.theme) {
                    currentTheme = data.theme;
                    applyTheme(data.theme);
                }
            } else {
                window.location.href = 'auth.html';
            }
        } catch (error) {
            console.error('Error loading user data:', error);
            throw error;
        }
    }

    async function loadFiles(path = '') {
        try {
            showLoading(true);
            let url = `server/get_files.php?path=${encodeURIComponent(path)}&search=${encodeURIComponent(document.getElementById('global-search').value)}`;
            const filterType = document.getElementById('filter-type').value;
            const filterSize = document.getElementById('filter-size').value;
            const filterDate = document.getElementById('filter-date').value;
            if (filterType !== 'all') url += `&filter_type=${filterType}`;
            if (filterSize !== 'all') url += `&filter_size=${filterSize}`;
            if (filterDate !== 'all') url += `&filter_date=${filterDate}`;
            const response = await fetch(url);
            const data = await response.json();
            if (data.error) throw new Error(data.error);
            let filteredFiles = data.files;
            if (currentSection !== 'all') filteredFiles = filterFilesBySection(filteredFiles, currentSection);
            filteredFiles = sortFiles(filteredFiles, currentSort);
            updateFileList(filteredFiles);
            updateStorageInfo(data.used, data.total);
            updateBreadcrumbs(path);
            currentPath = path;
            updateCurrentFolderInfo(data.folder_info);
            const emptyState = document.getElementById('empty-state');
            const fileGrid = document.getElementById('file-grid');
            const fileList = document.getElementById('file-list');
            if (filteredFiles.length === 0) {
                emptyState.classList.remove('hidden');
                fileGrid.classList.add('hidden');
                fileList.classList.add('hidden');
            } else {
                emptyState.classList.add('hidden');
                if (currentView === 'grid') {
                    fileGrid.classList.remove('hidden');
                    fileList.classList.add('hidden');
                } else {
                    fileGrid.classList.add('hidden');
                    fileList.classList.remove('hidden');
                }
            }
            updateSortMenuActive();
        } catch (error) {
            console.error('Error loading files:', error);
            showNotification('Ошибка загрузки файлов', 'error');
        } finally {
            showLoading(false);
        }
    }

    function updateCurrentFolderInfo(folderInfo) {
        const panel = document.getElementById('current-folder-info');
        const panelContainer = document.getElementById('current-folder-info-panel');
        if (folderInfo && (folderInfo.size > 0 || folderInfo.count > 0)) {
            panel.innerHTML = `
                <div class="folder-stat">
                    <i class="fas fa-file"></i>
                    <div class="stat-details">
                        <span class="stat-label">Файлов</span>
                        <span class="stat-value">${folderInfo.count}</span>
                    </div>
                </div>
                <div class="folder-stat">
                    <i class="fas fa-hdd"></i>
                    <div class="stat-details">
                        <span class="stat-label">Размер</span>
                        <span class="stat-value">${formatFileSize(folderInfo.size)}</span>
                    </div>
                </div>
            `;
            panelContainer.style.display = 'block';
        } else {
            panelContainer.style.display = 'none';
        }
    }

    function filterFilesBySection(files, section) {
        switch(section) {
            case 'images':
                return files.filter(f => 
                    ['jpg','jpeg','png','gif','bmp','svg','webp'].includes(f.extension) ||
                    (f.type === 'folder' && f.name.toLowerCase().includes('image'))
                );
            case 'documents':
                return files.filter(f => 
                    ['pdf','doc','docx','txt','rtf','xls','xlsx','ppt','pptx'].includes(f.extension) ||
                    (f.type === 'folder' && f.name.toLowerCase().includes('doc'))
                );
            case 'videos':
                return files.filter(f => 
                    ['mp4','avi','mkv','mov','wmv','flv','webm'].includes(f.extension) ||
                    (f.type === 'folder' && f.name.toLowerCase().includes('video'))
                );
            case 'audio':
                return files.filter(f => 
                    ['mp3','wav','flac','ogg','m4a','wma'].includes(f.extension) ||
                    (f.type === 'folder' && f.name.toLowerCase().includes('audio'))
                );
            case 'recent':
                return files.sort((a,b) => new Date(b.modified) - new Date(a.modified)).slice(0,50);
            default: return files;
        }
    }

    function loadSettings() {
        const settings = localStorage.getItem('settings');
        if (settings) {
            const data = JSON.parse(settings);
            document.getElementById('theme-select').value = data.theme || 'auto';
            document.getElementById('language-select').value = data.language || 'ru';
            document.getElementById('auto-sort').checked = data.autoSort !== false;
            document.getElementById('notify-upload').checked = data.notifyUpload !== false;
            document.getElementById('notify-delete').checked = data.notifyDelete !== false;
            if (data.language) currentLanguage = data.language;
        }
    }

    async function saveSettings() {
        const settings = {
            theme: document.getElementById('theme-select').value,
            language: document.getElementById('language-select').value,
            autoSort: document.getElementById('auto-sort').checked,
            notifyUpload: document.getElementById('notify-upload').checked,
            notifyDelete: document.getElementById('notify-delete').checked
        };
        localStorage.setItem('settings', JSON.stringify(settings));
        await updateUserTheme(settings.theme);
        applyTheme(settings.theme);
        currentLanguage = settings.language;
        showNotification('Настройки сохранены', 'success');
    }

    async function updateUserTheme(theme) {
        try {
            const formData = new FormData();
            formData.append('theme', theme);
            const response = await fetch('server/update_theme.php', { method: 'POST', body: formData });
            return await response.json();
        } catch (error) {
            console.error('Error updating theme:', error);
        }
    }

    async function loadSecuritySessions() {
        try {
            const response = await fetch('server/get_sessions.php');
            const data = await response.json();
            if (data.success) {
                const sessionsList = document.getElementById('sessions-list');
                sessionsList.innerHTML = '';
                if (!data.sessions.length) {
                    sessionsList.innerHTML = '<div class="empty-message">Нет активных сессий</div>';
                    return;
                }
                data.sessions.forEach(session => {
                    const el = document.createElement('div');
                    el.className = 'session-item';
                    el.innerHTML = `
                        <div class="session-info">
                            <div class="session-device">
                                <i class="fas fa-${session.device === 'mobile' ? 'mobile-alt' : 'desktop'}"></i>
                                ${session.device} - ${session.browser || 'Неизвестно'}
                            </div>
                            <div class="session-location">IP: ${session.location}</div>
                            <div class="session-time">Вход: ${session.time}</div>
                        </div>
                        ${!session.is_current ? `<button class="btn-logout-session" data-id="${session.id}"><i class="fas fa-sign-out-alt"></i></button>` : ''}
                    `;
                    sessionsList.appendChild(el);
                });
                document.querySelectorAll('.btn-logout-session').forEach(btn => {
                    btn.addEventListener('click', async function() {
                        if (confirm('Завершить эту сессию?')) await logoutSession(this.dataset.id);
                    });
                });
            }
        } catch (error) {
            console.error('Error loading sessions:', error);
        }
    }

    async function logoutSession(sessionId) {
        try {
            const response = await fetch(`server/logout_session.php?id=${sessionId}`);
            const data = await response.json();
            if (data.success) {
                showNotification('Сессия завершена', 'success');
                await loadSecuritySessions();
            }
        } catch (error) {
            console.error('Error logging out session:', error);
            showNotification('Ошибка завершения сессии', 'error');
        }
    }

    async function loadDevices() {
        try {
            const response = await fetch('server/get_devices.php');
            const data = await response.json();
            if (data.success) {
                const devicesList = document.getElementById('devices-list');
                devicesList.innerHTML = '';
                if (!data.devices.length) {
                    devicesList.innerHTML = '<div class="empty-message">Нет сохраненных устройств</div>';
                    return;
                }
                data.devices.forEach(device => {
                    const el = document.createElement('div');
                    el.className = 'device-item';
                    el.innerHTML = `
                        <div class="device-icon"><i class="fas fa-${device.type === 'mobile' ? 'mobile-alt' : 'desktop'}"></i></div>
                        <div class="device-info">
                            <div class="device-name">${device.name}</div>
                            <div class="device-browser">${device.browser}</div>
                            <div class="device-last">Последняя активность: ${device.lastActive}</div>
                        </div>
                        <button class="btn-remove-device" data-id="${device.id}" title="Удалить устройство"><i class="fas fa-times"></i></button>
                    `;
                    devicesList.appendChild(el);
                });
                document.querySelectorAll('.btn-remove-device').forEach(btn => {
                    btn.addEventListener('click', async function() {
                        if (confirm('Удалить это устройство?')) await removeDevice(this.dataset.id);
                    });
                });
            }
        } catch (error) {
            console.error('Error loading devices:', error);
        }
    }

    async function removeDevice(deviceId) {
        try {
            const response = await fetch(`server/remove_device.php?id=${deviceId}`);
            const data = await response.json();
            if (data.success) {
                showNotification('Устройство удалено', 'success');
                await loadDevices();
            }
        } catch (error) {
            console.error('Error removing device:', error);
            showNotification('Ошибка удаления устройства', 'error');
        }
    }

    async function loadSecurityLogs() {
        try {
            const response = await fetch('server/get_logs.php');
            const data = await response.json();
            if (data.success) {
                const logsList = document.getElementById('logs-list');
                logsList.innerHTML = '';
                if (!data.logs.length) {
                    logsList.innerHTML = '<div class="empty-message">Нет записей в логах</div>';
                    return;
                }
                data.logs.forEach(log => {
                    const el = document.createElement('div');
                    el.className = 'log-item';
                    el.innerHTML = `
                        <div class="log-header">
                            <div class="log-time">${log.time}</div>
                            <div class="log-action ${log.type}">${log.action}</div>
                        </div>
                        <div class="log-details">${log.details}</div>
                        <div class="log-footer"><span class="log-ip">IP: ${log.ip}</span></div>
                    `;
                    logsList.appendChild(el);
                });
            }
        } catch (error) {
            console.error('Error loading logs:', error);
        }
    }

    function updateFileList(files) {
        updateGridView(files);
        updateListView(files);
        clearSelection();
    }

    function updateGridView(files) {
        const grid = document.getElementById('file-grid');
        grid.innerHTML = '';
        files.forEach(file => grid.appendChild(createFileItem(file)));
    }

    function updateListView(files) {
        const tbody = document.getElementById('file-list-body');
        tbody.innerHTML = '';
        files.forEach(file => tbody.appendChild(createFileRow(file)));
    }

    function createFileItem(file) {
        const div = document.createElement('div');
        div.className = 'file-item';
        div.dataset.name = file.name;
        div.dataset.type = file.type;
        div.dataset.path = currentPath ? `${currentPath}/${file.name}` : file.name;
        if (selectedFiles.has(file.name)) div.classList.add('selected');
        div.addEventListener('dragend', () => { dragTarget = null; div.classList.remove('dragging'); });

        const filePath = div.dataset.path;
        const isImage = ['jpg','jpeg','png','gif','bmp','svg','webp'].includes(file.extension);
        const isVideo = ['mp4','webm','ogg','mov','avi'].includes(file.extension);
        let previewHtml = '';

        if (isImage) {
            const url = `server/view_file.php?path=${encodeURIComponent(filePath)}`;
            previewHtml = `<img src="${url}" alt="${file.name}" loading="lazy">`;
        } else if (isVideo) {
            const url = `server/view_file.php?path=${encodeURIComponent(filePath)}`;
            previewHtml = `<video muted preload="metadata"><source src="${url}#t=0.1" type="video/${file.extension}"></video>`;
        } else {
            previewHtml = getFileIcon(file);
        }

        const size = formatFileSize(file.size);
        div.innerHTML = `
            <div class="checkbox-wrapper">
                <input type="checkbox" class="modern-checkbox file-checkbox" ${selectedFiles.has(file.name) ? 'checked' : ''}>
                <label></label>
            </div>
            <div class="file-preview">
                ${previewHtml}
                ${file.type !== 'folder' ? `<span class="file-badge">${file.extension || 'file'}</span>` : ''}
            </div>
            <div class="file-info">
                <div class="file-name" title="${file.name}">${file.name}</div>
                <div class="file-meta"><span>${size}</span><span>${file.modified}</span></div>
            </div>
        `;

        div.addEventListener('click', (e) => {
            if (!e.target.classList.contains('file-checkbox') && !e.target.closest('.checkbox-wrapper')) {
                file.type === 'folder' ? loadFiles(currentPath ? `${currentPath}/${file.name}` : file.name) : previewFile(file);
            }
        });
        div.addEventListener('dblclick', () => {
            file.type === 'folder' ? loadFiles(currentPath ? `${currentPath}/${file.name}` : file.name) : previewFile(file);
        });
        div.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            // Выделяем только этот файл, снимаем остальные
            clearSelection();
            selectFile(file.name, true);
            showFileContextMenu(e, file);
        });
        div.setAttribute('draggable', 'true');
        div.addEventListener('dragstart', handleDragStart);
        div.addEventListener('dragover', handleDragOver);
        div.addEventListener('dragleave', handleDragLeave);
        div.addEventListener('drop', handleDrop);

        const checkbox = div.querySelector('.file-checkbox');
        checkbox.addEventListener('click', (e) => {
            e.stopPropagation();
            selectFile(file.name, checkbox.checked);
        });
        return div;
    }

    function createFileRow(file) {
        const tr = document.createElement('tr');
        tr.dataset.name = file.name;
        tr.dataset.type = file.type;
        tr.dataset.path = currentPath ? `${currentPath}/${file.name}` : file.name;
        if (selectedFiles.has(file.name)) tr.classList.add('selected');
        tr.addEventListener('dragend', () => { dragTarget = null; tr.classList.remove('dragging'); });

        const iconHtml = getFileIcon(file, true);
        const size = formatFileSize(file.size);
        tr.innerHTML = `
            <td class="col-checkbox">
                <div class="checkbox-wrapper">
                    <input type="checkbox" class="modern-checkbox" ${selectedFiles.has(file.name) ? 'checked' : ''}>
                    <label></label>
                </div>
            </td>
            <td class="col-name">${iconHtml}<span>${file.name}</span></td>
            <td class="col-size">${size}</td>
            <td class="col-modified">${file.modified}</td>
            <td class="col-type">${file.type === 'folder' ? 'Папка' : (file.extension || 'Файл')}</td>
            <td class="col-actions"><button class="action-btn" title="Действия"><i class="fas fa-ellipsis-v"></i></button></td>
        `;

        tr.addEventListener('click', (e) => {
            if (!e.target.classList.contains('action-btn') && !e.target.closest('.col-checkbox') && !e.target.closest('.checkbox-wrapper')) {
                file.type === 'folder' ? loadFiles(currentPath ? `${currentPath}/${file.name}` : file.name) : previewFile(file);
            }
        });
        tr.addEventListener('dblclick', () => {
            file.type === 'folder' ? loadFiles(currentPath ? `${currentPath}/${file.name}` : file.name) : previewFile(file);
        });
        tr.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            clearSelection();
            selectFile(file.name, true);
            showFileContextMenu(e, file);
        });
        tr.setAttribute('draggable', 'true');
        tr.addEventListener('dragstart', handleDragStart);
        tr.addEventListener('dragover', handleDragOver);
        tr.addEventListener('dragleave', handleDragLeave);
        tr.addEventListener('drop', handleDrop);

        const checkbox = tr.querySelector('.modern-checkbox');
        checkbox.addEventListener('click', (e) => {
            e.stopPropagation();
            selectFile(file.name, checkbox.checked);
        });
        tr.querySelector('.action-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            clearSelection();
            selectFile(file.name, true);
            showFileContextMenu(e, file);
        });
        return tr;
    }

    function getFileIcon(file, small = false) {
        const size = small ? '16px' : '48px';
        if (file.type === 'folder') return `<i class="fas fa-folder" style="font-size: ${size}; color: #fbbf24;"></i>`;
        const ext = file.extension || '';
        if (['jpg','jpeg','png','gif','bmp','svg','webp','ico'].includes(ext)) return `<i class="fas fa-image" style="font-size: ${size}; color: #10b981;"></i>`;
        if (['pdf','doc','docx','txt','rtf','odt'].includes(ext)) return `<i class="fas fa-file-alt" style="font-size: ${size}; color: #3b82f6;"></i>`;
        if (['xls','xlsx','csv','ods'].includes(ext)) return `<i class="fas fa-file-excel" style="font-size: ${size}; color: #10b981;"></i>`;
        if (['ppt','pptx','odp'].includes(ext)) return `<i class="fas fa-file-powerpoint" style="font-size: ${size}; color: #f97316;"></i>`;
        if (['mp4','avi','mkv','mov','wmv','flv','webm'].includes(ext)) return `<i class="fas fa-film" style="font-size: ${size}; color: #8b5cf6;"></i>`;
        if (['mp3','wav','flac','ogg','m4a','wma'].includes(ext)) return `<i class="fas fa-music" style="font-size: ${size}; color: #ec4899;"></i>`;
        if (['zip','rar','7z','tar','gz'].includes(ext)) return `<i class="fas fa-file-archive" style="font-size: ${size}; color: #f59e0b;"></i>`;
        if (['html','htm','css','js','php','py','java','cpp','json','xml'].includes(ext)) return `<i class="fas fa-code" style="font-size: ${size}; color: #8b5cf6;"></i>`;
        return `<i class="fas fa-file" style="font-size: ${size}; color: #94a3b8;"></i>`;
    }

    function formatFileSize(bytes) {
        if (bytes === 0 || bytes === undefined) return '0 Б';
        const k = 1024;
        const sizes = ['Б','КБ','МБ','ГБ','ТБ'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    function sortFiles(files, sortBy) {
        return [...files].sort((a,b) => {
            switch (sortBy) {
                case 'name-asc': return a.name.localeCompare(b.name);
                case 'name-desc': return b.name.localeCompare(a.name);
                case 'size-asc': return (a.size || 0) - (b.size || 0);
                case 'size-desc': return (b.size || 0) - (a.size || 0);
                case 'date-asc': return new Date(a.modified) - new Date(b.modified);
                case 'date-desc': return new Date(b.modified) - new Date(a.modified);
                case 'type-asc': return (a.extension || '').localeCompare(b.extension || '');
                case 'type-desc': return (b.extension || '').localeCompare(a.extension || '');
                default: return a.name.localeCompare(b.name);
            }
        });
    }

    function updateStorageInfo(used, total) {
        const usedGB = (used / (1024*1024*1024)).toFixed(2);
        const totalGB = (total / (1024*1024*1024)).toFixed(1);
        const freeGB = ((total - used) / (1024*1024*1024)).toFixed(2);
        const percent = Math.round((used / total) * 100);
        document.getElementById('storage-used').textContent = `${usedGB} ГБ`;
        document.getElementById('storage-free').textContent = `${freeGB} ГБ`;
        document.getElementById('storage-percent').textContent = `${percent}%`;
        const circle = document.querySelector('.progress-fill');
        if (circle) {
            const radius = 45;
            const circumference = 2 * Math.PI * radius;
            const offset = circumference - (percent / 100) * circumference;
            circle.style.strokeDasharray = `${circumference} ${circumference}`;
            circle.style.strokeDashoffset = offset;
        }
    }

    function updateStoragePeriodically() {
        setInterval(async () => {
            try {
                const response = await fetch(`server/get_storage.php?path=${encodeURIComponent(currentPath)}`);
                const data = await response.json();
                if (!data.error) updateStorageInfo(data.used, data.total);
            } catch (error) {
                console.error('Error updating storage:', error);
            }
        }, 30000);
    }

    function updateBreadcrumbs(path) {
        const breadcrumbs = document.getElementById('breadcrumbs');
        breadcrumbs.innerHTML = '';
        const home = document.createElement('a');
        home.href = '#';
        home.className = 'breadcrumb';
        home.textContent = 'Главная';
        home.onclick = (e) => { e.preventDefault(); loadFiles(''); };
        breadcrumbs.appendChild(home);
        if (path) {
            const parts = path.split('/');
            let currentPathBuild = '';
            parts.forEach(part => {
                if (part) {
                    const a = document.createElement('a');
                    a.href = '#';
                    a.className = 'breadcrumb';
                    a.textContent = part;
                    currentPathBuild += (currentPathBuild ? '/' : '') + part;
                    const pathToLoad = currentPathBuild;
                    a.onclick = (e) => { e.preventDefault(); loadFiles(pathToLoad); };
                    breadcrumbs.appendChild(a);
                }
            });
        }
    }

    function selectFile(filename, selected) {
        if (selected) {
            selectedFiles.add(filename);
        } else {
            selectedFiles.delete(filename);
        }
        // Обновляем визуал
        document.querySelectorAll(`.file-item[data-name="${CSS.escape(filename)}"], .file-list tr[data-name="${CSS.escape(filename)}"]`)
            .forEach(el => {
                const cb = el.querySelector('.modern-checkbox');
                if (cb) cb.checked = selected;
                el.classList.toggle('selected', selected);
            });
    }

    function selectAllFiles() {
        const allItems = document.querySelectorAll('.file-item, .file-list tbody tr');
        const allCheckboxes = document.querySelectorAll('.file-item .modern-checkbox, .file-list tbody .modern-checkbox');
        selectedFiles.clear();
        allItems.forEach((item, index) => {
            selectedFiles.add(item.dataset.name);
            if (allCheckboxes[index]) allCheckboxes[index].checked = true;
            item.classList.add('selected');
        });
    }

    function clearSelection() {
        selectedFiles.clear();
        document.querySelectorAll('.file-checkbox, .file-list input[type="checkbox"]:not(#select-all)').forEach(cb => cb.checked = false);
        document.querySelectorAll('.file-item.selected, .file-list tr.selected').forEach(el => el.classList.remove('selected'));
    }

    function showFileContextMenu(e, file) {
        const menu = document.getElementById('context-menu');
        menu.style.display = 'block';
        menu.style.left = `${e.pageX}px`;
        menu.style.top = `${e.pageY}px`;
        const editItem = menu.querySelector('.context-item[data-action="edit"]');
        const editable = ['txt','html','htm','css','js','json','xml','md','csv'];
        if (file.type === 'folder' || !editable.includes(file.extension)) {
            if (editItem) editItem.style.display = 'none';
        } else {
            if (editItem) editItem.style.display = 'flex';
        }
        // Сохраняем информацию о файле в dataset меню (для совместимости, но основные действия будут через selectedFiles)
        menu.dataset.fileName = file.name;
        menu.dataset.fileType = file.type;
        menu.dataset.fileExtension = file.extension || '';

        // Закрываем меню при клике вне
        setTimeout(() => {
            const closeHandler = (ev) => {
                if (!menu.contains(ev.target)) {
                    menu.style.display = 'none';
                    document.removeEventListener('click', closeHandler);
                }
            };
            document.addEventListener('click', closeHandler);
        }, 0);
    }

    function showEmptyAreaContextMenu(e) {
        const menu = document.getElementById('empty-context-menu');
        menu.style.display = 'block';
        menu.style.left = `${e.pageX}px`;
        menu.style.top = `${e.pageY}px`;
        const pasteItem = menu.querySelector('.context-item[data-action="paste"]');
        if (pasteItem) pasteItem.style.display = localStorage.getItem('clipboard') ? 'flex' : 'none';

        setTimeout(() => {
            const closeHandler = (ev) => {
                if (!menu.contains(ev.target)) {
                    menu.style.display = 'none';
                    document.removeEventListener('click', closeHandler);
                }
            };
            document.addEventListener('click', closeHandler);
        }, 0);
    }

    async function uploadFiles(files, targetPath = null) {
        if (!files || files.length === 0) return;
        document.getElementById('upload-modal').classList.add('active');
        const fileList = [];
        for (let i = 0; i < files.length; i++) {
            const item = files[i];
            if (item.webkitGetAsEntry) {
                const entry = item.webkitGetAsEntry();
                if (entry) await traverseFileTree(entry, '', fileList);
            } else if (item instanceof File) {
                fileList.push({ file: item, path: item.webkitRelativePath || item.name });
            }
        }
        displaySelectedFiles(fileList);
        window.selectedUploadFiles = fileList;
    }

    async function traverseFileTree(entry, path, result) {
        if (entry.isFile) {
            const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
            result.push({ file, path: path ? path + '/' + file.name : file.name });
        } else if (entry.isDirectory) {
            const dirReader = entry.createReader();
            const entries = await new Promise((resolve, reject) => dirReader.readEntries(resolve, reject));
            for (let e of entries) await traverseFileTree(e, path ? path + '/' + entry.name : entry.name, result);
        }
    }

    function displaySelectedFiles(fileList) {
        const container = document.getElementById('selected-files');
        container.innerHTML = '';
        let totalSize = 0;
        fileList.forEach(item => {
            totalSize += item.file.size;
            const div = document.createElement('div');
            div.className = 'selected-file';
            div.innerHTML = `
                <i class="fas fa-file"></i>
                <span class="file-name" title="${item.path}">${item.path}</span>
                <span class="file-size">${formatFileSize(item.file.size)}</span>
                <button class="file-remove" data-path="${item.path}"><i class="fas fa-times"></i></button>
            `;
            container.appendChild(div);
        });
        document.getElementById('upload-stats').textContent = `${fileList.length} файлов | ${formatFileSize(totalSize)}`;
        container.querySelectorAll('.file-remove').forEach(btn => {
            btn.addEventListener('click', function() {
                const path = this.dataset.path;
                window.selectedUploadFiles = window.selectedUploadFiles.filter(item => item.path !== path);
                this.closest('.selected-file').remove();
                const newTotal = window.selectedUploadFiles.reduce((acc, item) => acc + item.file.size, 0);
                document.getElementById('upload-stats').textContent = `${window.selectedUploadFiles.length} файлов | ${formatFileSize(newTotal)}`;
            });
        });
    }

    async function processUploadQueue() {
        if (uploadQueue.length === 0) {
            isUploading = false;
            totalUploaded = 0;
            totalToUpload = 0;
            document.getElementById('upload-close').disabled = false;
            await loadFiles(currentPath);
            setTimeout(() => {
                if (!isUploading) {
                    document.getElementById('upload-panel').classList.remove('active');
                    document.getElementById('upload-list').innerHTML = '';
                    document.getElementById('total-progress').style.width = '0%';
                    document.getElementById('upload-stats').textContent = '0 файлов | 0 байт';
                }
            }, 3000);
            return;
        }
        isUploading = true;
        const item = uploadQueue.shift();
        const panel = document.getElementById('upload-panel');
        panel.classList.add('active');
        const fileItem = document.createElement('div');
        fileItem.className = 'upload-item';
        fileItem.dataset.name = item.file.name;
        fileItem.innerHTML = `
            <div class="upload-icon"><i class="fas fa-file"></i></div>
            <div class="upload-info">
                <div class="upload-name">${item.path}</div>
                <div class="upload-progress"><div class="upload-progress-fill" style="width:0%"></div></div>
                <div class="upload-status"><span>0%</span><span>0 из ${formatFileSize(item.file.size)}</span></div>
            </div>
        `;
        document.getElementById('upload-list').appendChild(fileItem);
        item.element = fileItem;
        await uploadSingleFile(item);
        processUploadQueue();
    }

    async function uploadSingleFile({ file, path, element, targetPath }) {
        return new Promise(resolve => {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('path', targetPath);
            formData.append('relativePath', path);
            const xhr = new XMLHttpRequest();
            xhr.upload.addEventListener('progress', (e) => {
                if (e.lengthComputable) {
                    const percent = Math.round((e.loaded / e.total) * 100);
                    element.querySelector('.upload-progress-fill').style.width = percent + '%';
                    element.querySelector('.upload-status').innerHTML = `<span>${percent}%</span><span>${formatFileSize(e.loaded)} из ${formatFileSize(e.total)}</span>`;
                    const totalPercent = Math.round((totalUploaded + (e.loaded / e.total)) / totalToUpload * 100);
                    document.getElementById('total-progress').style.width = totalPercent + '%';
                }
            });
            xhr.addEventListener('load', async () => {
                totalUploaded++;
                document.getElementById('total-progress').style.width = Math.round(totalUploaded / totalToUpload * 100) + '%';
                try {
                    const response = JSON.parse(xhr.responseText);
                    if (response.success) {
                        element.classList.add('success');
                        if (localStorage.getItem('settings') && JSON.parse(localStorage.getItem('settings')).notifyUpload) showNotification(`${file.name} загружен`, 'success');
                    } else {
                        element.classList.add('error');
                        showNotification(`Ошибка загрузки ${file.name}: ${response.message}`, 'error');
                    }
                } catch (error) {
                    element.classList.add('error');
                    showNotification(`Ошибка загрузки ${file.name}`, 'error');
                }
                resolve();
            });
            xhr.addEventListener('error', () => {
                totalUploaded++;
                element.classList.add('error');
                showNotification(`Ошибка загрузки ${file.name}`, 'error');
                resolve();
            });
            xhr.open('POST', 'server/upload_file.php');
            xhr.send(formData);
        });
    }

    async function deleteFiles(files) {
        if (!files || files.size === 0) return;
        if (!confirm(`Удалить ${files.size} элемент(ов)?`)) return;
        try {
            const results = await Promise.all(Array.from(files).map(async name => {
                const path = currentPath ? `${currentPath}/${name}` : name;
                const response = await fetch(`server/delete_file.php?path=${encodeURIComponent(path)}`);
                return await response.json();
            }));
            const failed = results.filter(r => !r.success);
            const success = results.filter(r => r.success);
            if (failed.length) showNotification(`Удалено ${success.length} из ${files.size} элементов`, 'warning');
            else showNotification(`Удалено ${success.length} элементов`, 'success');
            await loadFiles(currentPath);
            clearSelection();
        } catch (error) {
            console.error('Error deleting files:', error);
            showNotification('Ошибка удаления', 'error');
        }
    }

    async function renameFile(oldName, newName) {
        if (!oldName || !newName.trim() || oldName === newName) return;
        try {
            const oldPath = currentPath ? `${currentPath}/${oldName}` : oldName;
            const response = await fetch(`server/rename_file.php?source=${encodeURIComponent(oldPath)}&target=${encodeURIComponent(newName.trim())}`);
            const data = await response.json();
            if (data.success) {
                showNotification('Файл переименован', 'success');
                await loadFiles(currentPath);
            } else {
                showNotification(data.message || 'Ошибка переименования', 'error');
            }
        } catch (error) {
            console.error('Error renaming file:', error);
            showNotification('Ошибка переименования', 'error');
        }
    }

    async function moveFile(sourceName, targetPath) {
        if (!sourceName || !targetPath) return;
        try {
            const source = currentPath ? `${currentPath}/${sourceName}` : sourceName;
            const response = await fetch(`server/move_file.php?source=${encodeURIComponent(source)}&target=${encodeURIComponent(targetPath)}`);
            const data = await response.json();
            if (data.success) {
                showNotification('Файл перемещен', 'success');
                await loadFiles(currentPath);
            } else {
                showNotification(data.message || 'Ошибка перемещения', 'error');
            }
        } catch (error) {
            console.error('Error moving file:', error);
            showNotification('Ошибка перемещения', 'error');
        }
    }

    async function editFile(filename) {
        const path = currentPath ? `${currentPath}/${filename}` : filename;
        try {
            const response = await fetch(`server/get_file_content.php?path=${encodeURIComponent(path)}`);
            const data = await response.json();
            if (data.success) {
                const modal = document.getElementById('edit-modal');
                const textarea = document.getElementById('edit-content');
                const saveBtn = document.getElementById('save-edit');
                textarea.value = data.content;
                modal.classList.add('active');
                modal.dataset.filename = filename;
                modal.dataset.path = path;
                setTimeout(() => textarea.focus(), 100);
                saveBtn.onclick = async () => {
                    const content = textarea.value;
                    const saveResponse = await fetch('server/edit_file.php', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: `path=${encodeURIComponent(path)}&content=${encodeURIComponent(content)}`
                    });
                    const saveData = await saveResponse.json();
                    if (saveData.success) {
                        showNotification('Файл сохранен', 'success');
                        modal.classList.remove('active');
                        await loadFiles(currentPath);
                    } else {
                        showNotification('Ошибка сохранения', 'error');
                    }
                };
            } else {
                showNotification(data.message || 'Ошибка загрузки файла', 'error');
            }
        } catch (error) {
            console.error('Error editing file:', error);
            showNotification('Ошибка загрузки файла', 'error');
        }
    }

    async function previewFile(file) {
        const modal = document.getElementById('preview-modal');
        const title = document.getElementById('preview-title');
        const body = document.getElementById('preview-body');
        const downloadBtn = modal.querySelector('[data-action="download-preview"]');
        title.textContent = file.name;
        const path = currentPath ? `${currentPath}/${file.name}` : file.name;
        downloadBtn.onclick = () => window.open(`server/download_file.php?path=${encodeURIComponent(path)}`, '_blank');
        if (file.extension === 'html' || file.extension === 'htm') {
            const iframe = document.createElement('iframe');
            iframe.src = `server/view_file.php?path=${encodeURIComponent(path)}`;
            iframe.style.cssText = 'width:100%;height:500px;border:none;';
            body.innerHTML = ''; body.appendChild(iframe);
        }
        else if (['jpg','jpeg','png','gif','bmp','svg','webp'].includes(file.extension)) {
            const img = document.createElement('img');
            img.src = `server/view_file.php?path=${encodeURIComponent(path)}`;
            img.alt = file.name;
            img.style.cssText = 'max-width:100%;max-height:70vh;object-fit:contain;';
            body.innerHTML = ''; body.appendChild(img);
        }
        else if (file.extension === 'pdf') {
            const iframe = document.createElement('iframe');
            iframe.src = `server/view_file.php?path=${encodeURIComponent(path)}`;
            iframe.style.cssText = 'width:100%;height:500px;border:none;';
            body.innerHTML = ''; body.appendChild(iframe);
        }
        else if (['txt','json','js','css','md','xml','csv','php','py','java','cpp'].includes(file.extension)) {
            try {
                const response = await fetch(`server/view_file.php?path=${encodeURIComponent(path)}`);
                const text = await response.text();
                const pre = document.createElement('pre');
                pre.style.cssText = 'white-space:pre-wrap;word-wrap:break-word;max-height:60vh;overflow:auto;padding:15px;background:var(--surface-dark);border-radius:var(--radius);';
                pre.textContent = text;
                body.innerHTML = ''; body.appendChild(pre);
            } catch (error) {
                body.innerHTML = `<p>Ошибка загрузки файла: ${error.message}</p>`;
            }
        } else {
            const url = `server/download_file.php?path=${encodeURIComponent(path)}`;
            body.innerHTML = `
                <div style="text-align:center;padding:40px 20px;">
                    <i class="fas fa-file" style="font-size:64px;color:var(--text-secondary);margin-bottom:20px;"></i>
                    <p style="margin-bottom:20px;color:var(--text-secondary);">Предпросмотр недоступен</p>
                    <a href="${url}" download class="btn-primary">Скачать файл</a>
                </div>`;
        }
        modal.classList.add('active');
        modal.dataset.filePath = path;
    }

    function checkTheme() {
        applyTheme(localStorage.getItem('theme') || currentTheme);
    }

    function applyTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
        currentTheme = theme;
    }

    function updateUserInterface() {
        if (!currentUser) return;
        document.getElementById('username').textContent = currentUser.name;
        document.getElementById('user-fullname').textContent = currentUser.name;
        document.getElementById('user-email').textContent = currentUser.email;
        const avatar = document.getElementById('user-avatar');
        const avatarLarge = document.querySelector('.user-avatar-large');
        if (currentUser.photo) {
            avatar.innerHTML = `<img src="${currentUser.photo}" alt="${currentUser.name}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
            if (avatarLarge) avatarLarge.innerHTML = `<img src="${currentUser.photo}" alt="${currentUser.name}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
        } else {
            const initials = currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0,2);
            avatar.textContent = initials;
            if (avatarLarge) avatarLarge.textContent = initials;
        }
    }

    function showNotification(message, type = 'info') {
        let container = document.getElementById('notification-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'notification-container';
            container.className = 'notification-container';
            document.body.appendChild(container);
        }
        const item = document.createElement('div');
        item.className = `notification ${type}`;
        let icon = 'info-circle';
        if (type === 'success') icon = 'check-circle';
        else if (type === 'error') icon = 'exclamation-circle';
        else if (type === 'warning') icon = 'exclamation-triangle';
        item.innerHTML = `
            <div class="notification-icon"><i class="fas fa-${icon}"></i></div>
            <div class="notification-content"><div class="notification-message">${message}</div></div>
            <button class="notification-close"><i class="fas fa-times"></i></button>
        `;
        container.appendChild(item);
        setTimeout(() => item.classList.add('show'), 10);
        item.querySelector('.notification-close').addEventListener('click', () => {
            item.classList.remove('show');
            setTimeout(() => item.remove(), 300);
        });
        setTimeout(() => {
            if (item.parentNode) {
                item.classList.remove('show');
                setTimeout(() => item.remove(), 300);
            }
        }, 5000);
    }

    function showLoading(show) {
        const loading = document.getElementById('loading-overlay');
        if (loading) loading.classList.toggle('show', show);
    }

    // Drag & Drop
    function handleDragStart(e) {
        dragTarget = this;
        e.dataTransfer.setData('text/plain', this.dataset.name);
        e.dataTransfer.effectAllowed = 'move';
        this.classList.add('dragging');
    }

    function handleDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (this.dataset.type === 'folder' && this !== dragTarget) this.classList.add('drag-over');
    }

    function handleDragLeave(e) {
        this.classList.remove('drag-over');
    }

    async function handleDrop(e) {
        e.preventDefault();
        this.classList.remove('drag-over');
        if (this.dataset.type === 'folder' && dragTarget) {
            const source = dragTarget.dataset.name;
            const target = this.dataset.name;
            const targetPath = currentPath ? `${currentPath}/${target}` : target;
            await moveFile(source, targetPath);
        }
        dragTarget = null;
    }

    function setupDragAndDrop() {
        function preventDefaults(e) { e.preventDefault(); e.stopPropagation(); }
        ['dragenter','dragover','dragleave','drop'].forEach(eventName => {
            document.addEventListener(eventName, preventDefaults, false);
        });
        document.addEventListener('drop', async (e) => {
            const types = e.dataTransfer.types;
            if (types && Array.from(types).includes('Files')) {
                e.preventDefault();
                const items = e.dataTransfer.items;
                if (items) {
                    const files = [];
                    for (let i = 0; i < items.length; i++) files.push(items[i]);
                    await uploadFiles(files, currentPath);
                }
            }
        });
    }

    function setupSmartSearch() {
        let searchTimeout;
        const input = document.getElementById('global-search');
        const clear = document.getElementById('search-clear');
        input.addEventListener('input', function() {
            clear.style.display = this.value ? 'flex' : 'none';
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => loadFiles(currentPath), 300);
        });
        clear.addEventListener('click', () => {
            input.value = '';
            clear.style.display = 'none';
            loadFiles(currentPath);
        });
    }

    function setupKeyboardShortcuts() {
        document.addEventListener('keydown', function(e) {
            if (e.ctrlKey && e.key === 'a') { e.preventDefault(); selectAllFiles(); }
            if (e.key === 'Delete') { e.preventDefault(); if (selectedFiles.size) deleteFiles(selectedFiles); }
            if (e.key === 'F2') { e.preventDefault(); if (selectedFiles.size === 1) showRenameModal(); }
            if (e.key === 'F5') { e.preventDefault(); loadFiles(currentPath); }
            if (e.ctrlKey && e.key === 'd') { e.preventDefault(); clearSelection(); }
            if (e.ctrlKey && e.key === 'f') { e.preventDefault(); document.getElementById('global-search').focus(); }
            if (e.ctrlKey && e.key === 'u') { e.preventDefault(); document.getElementById('upload-btn').click(); }
            if (e.ctrlKey && e.key === 'n') { e.preventDefault(); document.getElementById('new-folder-modal').classList.add('active'); }
        });
    }

    function setupOfflineSupport() {
        window.addEventListener('online', () => { showNotification('Соединение восстановлено', 'success'); syncOfflineChanges(); });
        window.addEventListener('offline', () => showNotification('Отсутствует соединение', 'warning'));
    }

    async function syncOfflineChanges() {
        const changes = localStorage.getItem('offline_changes');
        if (changes) {
            try { console.log('Syncing offline changes', JSON.parse(changes)); localStorage.removeItem('offline_changes'); }
            catch(e) { console.error(e); }
        }
    }

    function showRenameModal() {
        if (selectedFiles.size !== 1) {
            showNotification('Выберите один файл для переименования', 'warning');
            return;
        }
        const oldName = Array.from(selectedFiles)[0];
        const modal = document.getElementById('rename-modal');
        const input = document.getElementById('rename-name');
        input.value = oldName;
        input.select();
        modal.classList.add('active');
        modal.dataset.oldName = oldName;
    }

    // ---------- Профиль ----------
    function openProfileModal() {
        if (!currentUser) return;
        document.getElementById('profile-username').value = currentUser.name;
        document.getElementById('profile-email').value = currentUser.email;
        const preview = document.getElementById('avatar-preview');
        if (currentUser.photo) {
            preview.innerHTML = `<img src="${currentUser.photo}" alt="Avatar">`;
        } else {
            preview.innerHTML = '<i class="fas fa-user"></i>';
        }
        document.getElementById('profile-modal').classList.add('active');
    }

    async function uploadAvatar(file) {
        const formData = new FormData();
        formData.append('avatar', file);
        try {
            const resp = await fetch('server/update_avatar.php', { method: 'POST', body: formData });
            const data = await resp.json();
            if (data.success) {
                currentUser.photo = data.photo;
                updateUserInterface();
                const preview = document.getElementById('avatar-preview');
                preview.innerHTML = `<img src="${data.photo}" alt="Avatar">`;
                showNotification('Фото обновлено', 'success');
            } else {
                showNotification(data.message || 'Ошибка загрузки', 'error');
            }
        } catch (e) {
            showNotification('Ошибка сети', 'error');
        }
    }

    async function deleteAvatar() {
        try {
            const resp = await fetch('server/delete_avatar.php');
            const data = await resp.json();
            if (data.success) {
                currentUser.photo = null;
                updateUserInterface();
                document.getElementById('avatar-preview').innerHTML = '<i class="fas fa-user"></i>';
                showNotification('Фото удалено', 'success');
            } else {
                showNotification(data.message || 'Ошибка удаления', 'error');
            }
        } catch (e) {
            showNotification('Ошибка сети', 'error');
        }
    }

    // ---------- Адаптивность QR ----------
    function isMobile() {
        return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth <= 768;
    }

    function updateQRVisibility() {
        const scanBtn = document.querySelector('.user-menu-item[data-action="scan-qr"]');
        if (!isMobile()) {
            if (scanBtn) scanBtn.style.display = 'none';
            const qrModal = document.getElementById('qr-scanner-modal');
            if (qrModal) qrModal.style.display = 'none';
        } else {
            if (scanBtn) scanBtn.style.display = 'flex';
        }
    }

    // QR-сканер (для мобильных)
    let html5QrCode = null;
    let qrSliderActive = false;

    function openQrScanner() {
        if (!isMobile()) return;
        const modal = document.getElementById('qr-scanner-modal');
        modal.classList.add('active');
        const readerDiv = document.getElementById('qr-reader');
        const errorDiv = document.getElementById('qr-reader-error');
        const confirmSection = document.getElementById('qr-confirm-section');
        confirmSection.classList.add('hidden');
        errorDiv.classList.add('hidden');
        readerDiv.innerHTML = '';

        if (!html5QrCode) html5QrCode = new Html5Qrcode("qr-reader");

        html5QrCode.start(
            { facingMode: "environment" },
            { fps: 10, qrbox: 250 },
            (decodedText) => {
                html5QrCode.stop().then(() => showQrConfirm(decodedText)).catch(err => console.warn('Stop scanner error', err));
            },
            () => {}
        ).catch(err => {
            errorDiv.textContent = 'Ошибка камеры: ' + (err.message || err);
            errorDiv.classList.remove('hidden');
        });

        const closeHandler = () => {
            if (html5QrCode && html5QrCode.isScanning) html5QrCode.stop().catch(e => {});
        };
        modal.querySelector('.modal-close').addEventListener('click', closeHandler, { once: true });
        modal.addEventListener('click', (e) => { if (e.target === modal) closeHandler(); }, { once: true });
    }

    function showQrConfirm(token) {
        document.getElementById('qr-reader').classList.add('hidden');
        const confirmSection = document.getElementById('qr-confirm-section');
        confirmSection.classList.remove('hidden');

        const sliderContainer = confirmSection.querySelector('.qr-confirm-slider-container');
        sliderContainer.innerHTML = `
            <div class="qr-slider-track" id="qr-slider-track">
                <div class="qr-slider-fill" id="qr-slider-fill"></div>
                <div class="qr-slider-thumb" id="qr-slider-thumb">
                    <i class="fas fa-chevron-right"></i>
                </div>
            </div>
            <p class="qr-slider-label">Сдвиньте для подтверждения</p>
        `;

        const track = document.getElementById('qr-slider-track');
        const thumb = document.getElementById('qr-slider-thumb');
        const fill = document.getElementById('qr-slider-fill');
        let isDragging = false;

        function setPosition(clientX) {
            const rect = track.getBoundingClientRect();
            let left = clientX - rect.left;
            left = Math.max(4, Math.min(left, rect.width - 52));
            const percent = ((left - 4) / (rect.width - 56)) * 100;
            thumb.style.left = left + 'px';
            fill.style.width = percent + '%';
            const arrow = thumb.querySelector('i');
            arrow.style.transform = percent > 80 ? 'rotate(90deg)' : 'rotate(0deg)';
            return percent;
        }

        function onStart(e) {
            if (qrSliderActive) return;
            isDragging = true;
            sliderContainer.classList.add('swiping');
            e.preventDefault();
        }

        function onMove(e) {
            if (!isDragging) return;
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const percent = setPosition(clientX);
            if (percent >= 100) finishConfirmation();
        }

        function onEnd() {
            if (!isDragging) return;
            isDragging = false;
            sliderContainer.classList.remove('swiping');
            const percent = parseFloat(fill.style.width) || 0;
            if (percent >= 100) finishConfirmation();
            else {
                thumb.style.left = '4px';
                fill.style.width = '0%';
                thumb.querySelector('i').style.transform = 'rotate(0deg)';
            }
        }

        function finishConfirmation() {
            if (qrSliderActive) return;
            qrSliderActive = true;
            sliderContainer.classList.add('confirmed');
            thumb.removeEventListener('mousedown', onStart);
            thumb.removeEventListener('touchstart', onStart);
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('touchmove', onMove);
            document.removeEventListener('mouseup', onEnd);
            document.removeEventListener('touchend', onEnd);

            setTimeout(() => confirmQrLogin(token), 600);
        }

        thumb.addEventListener('mousedown', onStart);
        thumb.addEventListener('touchstart', onStart, { passive: false });
        document.addEventListener('mousemove', onMove);
        document.addEventListener('touchmove', onMove, { passive: false });
        document.addEventListener('mouseup', onEnd);
        document.addEventListener('touchend', onEnd);
    }

    async function confirmQrLogin(token) {
        let csrfToken = '';
        try {
            const resp = await fetch('server/get_csrf_token.php');
            const d = await resp.json();
            if (!d.success) { showNotification('Ошибка безопасности', 'error'); qrSliderActive = false; return; }
            csrfToken = d.csrf_token;
        } catch (e) {
            showNotification('Не удалось получить токен безопасности', 'error');
            qrSliderActive = false;
            return;
        }

        const formData = new URLSearchParams();
        formData.append('token', token);
        formData.append('csrf_token', csrfToken);

        try {
            const res = await fetch('server/qr_confirm.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: formData.toString()
            });
            const data = await res.json();
            if (data.success) {
                showNotification('Вход подтверждён', 'success');
                document.getElementById('qr-scanner-modal').classList.remove('active');
                resetSlider();
                qrSliderActive = false;
            } else {
                showNotification(data.message || 'Ошибка подтверждения', 'error');
                resetSlider();
                qrSliderActive = false;
            }
        } catch (e) {
            showNotification('Ошибка сети', 'error');
            resetSlider();
            qrSliderActive = false;
        }
    }

    function resetSlider() {
        const thumb = document.getElementById('qr-slider-thumb');
        const fill = document.getElementById('qr-slider-fill');
        if (thumb && fill) {
            thumb.style.left = '4px';
            fill.style.width = '0%';
            const icon = thumb.querySelector('i');
            if (icon) icon.style.transform = 'rotate(0deg)';
        }
    }

    // ==================== Настройка обработчиков событий ====================
    function setupEventListeners() {
        document.getElementById('refresh-btn').addEventListener('click', () => loadFiles(currentPath));

        document.querySelector('.user-menu-item[data-action="profile"]').addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('user-menu').classList.remove('show');
            openProfileModal();
        });
        document.getElementById('upload-avatar-btn').addEventListener('click', () => {
            document.getElementById('avatar-input').click();
        });
        document.getElementById('avatar-input').addEventListener('change', (e) => {
            if (e.target.files[0]) uploadAvatar(e.target.files[0]);
        });
        document.getElementById('delete-avatar-btn').addEventListener('click', deleteAvatar);

        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', function(e) {
                e.preventDefault();
                document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
                this.classList.add('active');
                currentSection = this.dataset.section;
                loadFiles(currentPath);
            });
        });
        document.querySelectorAll('.quick-item').forEach(item => {
            item.addEventListener('click', function(e) {
                e.preventDefault();
                loadFiles(this.dataset.path);
            });
        });
        document.getElementById('filter-type').addEventListener('change', () => loadFiles(currentPath));
        document.getElementById('filter-size').addEventListener('change', () => loadFiles(currentPath));
        document.getElementById('filter-date').addEventListener('change', () => loadFiles(currentPath));
        document.getElementById('sort-select').addEventListener('change', function() {
            currentSort = this.value;
            loadFiles(currentPath);
        });
        document.getElementById('upload-btn').addEventListener('click', () => document.getElementById('upload-modal').classList.add('active'));
        document.getElementById('empty-upload').addEventListener('click', () => document.getElementById('upload-modal').classList.add('active'));
        document.getElementById('browse-files').addEventListener('click', () => document.getElementById('file-input').click());
        document.getElementById('file-input').addEventListener('change', (e) => uploadFiles(e.target.files, currentPath));
        document.getElementById('start-upload').addEventListener('click', () => {
            if (window.selectedUploadFiles?.length) {
                window.selectedUploadFiles.forEach(item => uploadQueue.push({ file: item.file, path: item.path, targetPath: currentPath }));
                document.getElementById('upload-modal').classList.remove('active');
                document.getElementById('selected-files').innerHTML = '';
                if (!isUploading) processUploadQueue();
            }
        });
        document.getElementById('create-folder').addEventListener('click', async () => {
            const name = document.getElementById('folder-name').value.trim();
            if (name) {
                await createFolder(name);
                document.getElementById('new-folder-modal').classList.remove('active');
                document.getElementById('folder-name').value = '';
            }
        });
        document.querySelector('#empty-context-menu .context-item[data-action="create-folder"]').addEventListener('click', () => {
            document.getElementById('new-folder-modal').classList.add('active');
        });
        document.querySelector('#empty-context-menu .context-item[data-action="upload-file"]').addEventListener('click', () => {
            document.getElementById('upload-modal').classList.add('active');
        });
        document.querySelector('#empty-context-menu .context-item[data-action="paste"]').addEventListener('click', () => {
            if (localStorage.getItem('clipboard')) showNotification('Функция вставки в разработке', 'info');
        });
        document.getElementById('confirm-rename').addEventListener('click', () => {
            const modal = document.getElementById('rename-modal');
            const oldName = modal.dataset.oldName;
            const newName = document.getElementById('rename-name').value.trim();
            if (oldName && newName && oldName !== newName) {
                renameFile(oldName, newName);
                modal.classList.remove('active');
                document.getElementById('rename-name').value = '';
            }
        });

        // Контекстное меню – используем selectedFiles для действий
        document.querySelectorAll('#context-menu .context-item').forEach(item => {
            item.addEventListener('click', function(e) {
                e.stopPropagation(); // предотвращаем закрытие меню до выполнения действия
                const action = this.dataset.action;
                // Получаем имя выделенного файла (должен быть ровно один)
                if (selectedFiles.size === 0) {
                    closeAllContextMenus();
                    return;
                }
                const fileName = Array.from(selectedFiles)[0];
                // Находим объект файла (не обязательно, но для edit нужно расширение)
                const fileElement = document.querySelector(`.file-item[data-name="${CSS.escape(fileName)}"], .file-list tr[data-name="${CSS.escape(fileName)}"]`);
                const fileType = fileElement?.dataset.type;
                const fileExtension = fileElement?.dataset.type === 'file' ? (fileElement.querySelector('.file-badge')?.textContent || '') : '';

                switch (action) {
                    case 'open':
                        if (fileType === 'folder') {
                            loadFiles(currentPath ? `${currentPath}/${fileName}` : fileName);
                        } else {
                            previewFile({ name: fileName, type: fileType, extension: fileExtension });
                        }
                        break;
                    case 'download':
                        downloadFile(fileName);
                        break;
                    case 'rename':
                        showRenameModal();
                        break;
                    case 'copy':
                        localStorage.setItem('clipboard', JSON.stringify({ type: 'copy', files: [fileName], path: currentPath }));
                        showNotification('Файл скопирован', 'success');
                        break;
                    case 'move':
                        localStorage.setItem('clipboard', JSON.stringify({ type: 'move', files: [fileName], path: currentPath }));
                        showNotification('Файл подготовлен для перемещения', 'success');
                        break;
                    case 'edit':
                        editFile(fileName);
                        break;
                    case 'delete':
                        deleteFiles(selectedFiles);
                        break;
                }
                closeAllContextMenus();
            });
        });

        document.querySelector('.file-area').addEventListener('contextmenu', (e) => {
            if (!e.target.closest('.file-item') && !e.target.closest('.file-list tbody tr')) {
                e.preventDefault();
                clearSelection();
                showEmptyAreaContextMenu(e);
            }
        });

       const clearSelBtn = document.getElementById('clear-selection');
if (clearSelBtn) {
    clearSelBtn.addEventListener('click', clearSelection);
}
        document.getElementById('select-all').addEventListener('change', (e) => e.target.checked ? selectAllFiles() : clearSelection());
        document.querySelectorAll('.view-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                currentView = btn.dataset.view;
                document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById('file-grid').classList.toggle('hidden', currentView !== 'grid');
                document.getElementById('file-list').classList.toggle('hidden', currentView === 'grid');
            });
        });
        document.querySelector('.user-menu-item[data-action="settings"]').addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('settings-modal').classList.add('active');
        });
        document.getElementById('save-settings').addEventListener('click', saveSettings);
        document.getElementById('browse-path').addEventListener('click', () => showNotification('Выбор папки доступен в десктопной версии', 'info'));
        document.querySelector('.user-menu-item[data-action="security"]').addEventListener('click', async (e) => {
            e.preventDefault();
            document.getElementById('security-modal').classList.add('active');
            await loadSecuritySessions();
            await loadDevices();
            await loadSecurityLogs();
        });
        document.querySelectorAll('.security-tab').forEach(tab => {
            tab.addEventListener('click', function() {
                document.querySelectorAll('.security-tab').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.security-panel').forEach(p => p.classList.remove('active'));
                this.classList.add('active');
                document.getElementById(this.dataset.tab + '-panel').classList.add('active');
            });
        });
        document.getElementById('logout-all').addEventListener('click', async () => {
            if (confirm('Завершить все сессии кроме текущей?')) {
                try {
                    await fetch('server/logout_all.php');
                    showNotification('Все сессии завершены', 'success');
                    await loadSecuritySessions();
                } catch (e) { showNotification('Ошибка', 'error'); }
            }
        });
        document.querySelectorAll('.modal-close, .btn-secondary[data-modal]').forEach(btn => {
            btn.addEventListener('click', () => document.getElementById(btn.dataset.modal).classList.remove('active'));
        });
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('active'); });
        });
        document.getElementById('upload-close').addEventListener('click', () => {
            if (!isUploading) {
                document.getElementById('upload-panel').classList.remove('active');
                document.getElementById('upload-list').innerHTML = '';
                uploadQueue = [];
            } else showNotification('Дождитесь завершения загрузки', 'warning');
        });
        document.getElementById('user-btn').addEventListener('click', () => document.getElementById('user-menu').classList.toggle('show'));
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.user-dropdown')) document.getElementById('user-menu').classList.remove('show');
        });
        document.querySelector('.user-menu-item[data-action="theme"]').addEventListener('click', (e) => { e.preventDefault(); showThemeModal(); });
        document.querySelector('.user-menu-item[data-action="scan-qr"]')?.addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('user-menu').classList.remove('show');
            if (isMobile()) openQrScanner();
        });
        document.querySelector('.logout').addEventListener('click', async (e) => {
            e.preventDefault();
            try {
                await fetch('server/logout.php');
                localStorage.removeItem('auth_token');
                window.location.href = 'auth.html';
            } catch (e) { window.location.href = 'auth.html'; }
        });
        document.getElementById('folder-name').addEventListener('keypress', (e) => { if (e.key === 'Enter') document.getElementById('create-folder').click(); });
        document.getElementById('rename-name').addEventListener('keypress', (e) => { if (e.key === 'Enter') document.getElementById('confirm-rename').click(); });

        function closeAllContextMenus() {
            document.querySelectorAll('.context-menu').forEach(m => m.style.display = 'none');
        }

        async function createFolder(name) {
            if (!name.trim()) { showNotification('Введите имя папки', 'warning'); return; }
            try {
                const response = await fetch(`server/create_folder.php?path=${encodeURIComponent(currentPath)}&name=${encodeURIComponent(name)}`);
                const data = await response.json();
                if (data.success) { showNotification('Папка создана', 'success'); await loadFiles(currentPath); }
                else showNotification(data.message || 'Ошибка создания папки', 'error');
            } catch (error) { showNotification('Ошибка создания папки', 'error'); }
        }

        function downloadFile(filename) {
            if (!filename) return;
            const path = currentPath ? `${currentPath}/${filename}` : filename;
            const url = `server/download_file.php?path=${encodeURIComponent(path)}`;
            // Надёжная инициация скачивания
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            setTimeout(() => {
                document.body.removeChild(link);
            }, 100);
        }

        function showThemeModal() {
            const modal = document.createElement('div');
            modal.className = 'modal active';
            modal.innerHTML = `
                <div class="modal-content">
                    <div class="modal-header">
                        <h3><i class="fas fa-palette"></i> Выберите тему</h3>
                        <button class="modal-close">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div class="theme-options">
                            <div class="theme-option ${currentTheme === 'auto' ? 'active' : ''}" data-theme="auto">
                                <div class="theme-preview auto-theme"><div class="theme-half dark"></div><div class="theme-half light"></div></div>
                                <h4>Автоматически</h4><p>Следует системным настройкам</p>
                            </div>
                            <div class="theme-option ${currentTheme === 'light' ? 'active' : ''}" data-theme="light">
                                <div class="theme-preview light-theme"></div>
                                <h4>Светлая</h4><p>Классическая светлая тема</p>
                            </div>
                            <div class="theme-option ${currentTheme === 'dark' ? 'active' : ''}" data-theme="dark">
                                <div class="theme-preview dark-theme"></div>
                                <h4>Тёмная</h4><p>Удобная для глаз тёмная тема</p>
                            </div>
                        </div>
                    </div>
                </div>`;
            document.body.appendChild(modal);
            modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
            modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
            modal.querySelectorAll('.theme-option').forEach(option => {
                option.addEventListener('click', function() {
                    const theme = this.dataset.theme;
                    applyTheme(theme);
                    updateUserTheme(theme);
                    modal.remove();
                    showNotification(`Тема изменена на ${theme === 'auto' ? 'авто' : theme === 'light' ? 'светлую' : 'тёмную'}`, 'success');
                });
            });
        }
    }

    init();
});