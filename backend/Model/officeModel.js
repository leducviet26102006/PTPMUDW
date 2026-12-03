
let offices = [];

// Xác định Cache đã được tải dữ liệu hay chưa
let isLoaded = false;

// Lấy toàn bộ danh sách văn phòng
export const getOffices = () => {
    return offices;
};

// Lưu danh sách văn phòng vào Cache
export const setOffices = (data) => {
    if (!Array.isArray(data)) {
        throw new Error("Dữ liệu văn phòng phải là một mảng");
    }

    offices = data;
    isLoaded = true;
};

// Kiểm tra Cache đã được tải hay chưa
export const isOfficesLoaded = () => {
    return isLoaded;
};

// Lấy danh sách văn phòng theo tầng
export const getOfficesByFloor = (maTang) => {
    return offices.filter(
        item => Number(item.MaTang) === Number(maTang)
    );
};

// Lấy thông tin một văn phòng theo mã mặt bằng
export const getOfficeById = (maMatBang) => {
    return offices.find(
        item => Number(item.MaMatBang) === Number(maMatBang)
    ) || null;
};

// Lấy thông tin văn phòng theo mã số
export const getOfficeByCode = (maSo) => {
    return offices.find(
        item => item.MaSo === maSo
    ) || null;
};

// Thêm văn phòng vào Cache
export const addOffice = (office) => {
    offices.push(office);
};

// Cập nhật thông tin văn phòng trong Cache
export const updateOffice = (maMatBang, newData) => {
    const index = offices.findIndex(
        item => Number(item.MaMatBang) === Number(maMatBang)
    );

    if (index === -1) {
        return false;
    }

    offices[index] = {
        ...offices[index],
        ...newData
    };

    return true;
};

// Xóa văn phòng khỏi Cache
export const deleteOffice = (maMatBang) => {
    const index = offices.findIndex(
        item => Number(item.MaMatBang) === Number(maMatBang)
    );

    if (index === -1) {
        return false;
    }

    offices.splice(index, 1);

    return true;
};

// Xóa toàn bộ Cache
export const clearOffices = () => {
    offices = [];
    isLoaded = false;
};
