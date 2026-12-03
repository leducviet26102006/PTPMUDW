let apartments = [];

// Xác định Cache đã được tải dữ liệu hay chưa
let isLoaded = false;

// Lấy toàn bộ danh sách căn hộ
export const getApartments = () => {
    return apartments;
};

// Lưu danh sách căn hộ vào Cache
export const setApartments = (data) => {
    if (!Array.isArray(data)) {
        throw new Error("Dữ liệu căn hộ phải là một mảng");
    }

    apartments = data;
    isLoaded = true;
};

// Kiểm tra Cache đã được tải hay chưa
export const isApartmentsLoaded = () => {
    return isLoaded;
};

export const getApartmentsByFloor = (maTang) => {
    return apartments.filter(
        item => Number(item.MaTang) === Number(maTang)
    );
};

// Lấy thông tin một căn hộ theo mã
export const getApartmentById = (maCanHo) => {
    return apartments.find(
        (item) => item.maCanHo === maCanHo
    ) || null;
};

// Thêm căn hộ vào Cache
export const addApartment = (apartment) => {
    apartments.push(apartment);
};

// Cập nhật thông tin căn hộ trong Cache
export const updateApartment = (maCanHo, newData) => {
    const index = apartments.findIndex(
        (item) => item.maCanHo === maCanHo
    );

    if (index === -1) {
        return false;
    }

    apartments[index] = {
        ...apartments[index],
        ...newData
    };

    return true;
};

// Xóa căn hộ khỏi Cache
export const deleteApartment = (maCanHo) => {
    const index = apartments.findIndex(
        (item) => item.maCanHo === maCanHo
    );

    if (index === -1) {
        return false;
    }

    apartments.splice(index, 1);

    return true;
};

// Xóa toàn bộ Cache
export const clearApartments = () => {
    apartments = [];
    isLoaded = false;
};
